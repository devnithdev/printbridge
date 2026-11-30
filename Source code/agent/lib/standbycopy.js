// The standby main computer: a printer computer chosen on the main computer
// keeps a copy of its settings, so it can take over (desktop/lib/takeover.js).
// The copy crosses the office network locked with the standby's own key, and is
// kept in the website folder that only the system and administrators can open.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const durable = require("./durable");

const KEY_FILE = (dir) => path.join(dir, "standby-key.json");
const COPY_FILE = (dir) => path.join(dir, "standby-copy.json");

const keyPrint = (publicKey) => crypto.createHash("sha256").update(String(publicKey).trim()).digest("hex");

const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };

// AES-256-GCM, its one-time key locked with the receiver's RSA key.
function encrypt(publicKey, value) {
  const key = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return {
    key: crypto.publicEncrypt(Object.assign({ key: publicKey }, OAEP), key).toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  };
}

function decrypt(privateKey, box) {
  const b = (text) => Buffer.from(String(text || ""), "base64");
  const key = crypto.privateDecrypt(Object.assign({ key: privateKey }, OAEP), b(box.key));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, b(box.iv), { authTagLength: 16 });
  decipher.setAuthTag(b(box.tag));
  return JSON.parse(Buffer.concat([decipher.update(b(box.data)), decipher.final()]).toString("utf8"));
}

function usable(copy) {
  return !!(copy && /^srv_[a-f0-9]{6,40}$/.test(copy.serverId) && copy.db && Array.isArray(copy.db.agents) && Array.isArray(copy.db.printers));
}

// The printer computer's side. dir: the locked folder; statusFile: a readable
// note (whose copy, when) for the Check page; send: to the website; website():
// the address it is connected to.
function keeper({ dir, statusFile, send, website, log }) {
  function keys() {
    const kept = durable.readJson(KEY_FILE(dir));
    if (kept && kept.publicKey && kept.privateKey) return kept;
    const made = crypto.generateKeyPairSync("rsa", {
      modulusLength: 3072,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    fs.mkdirSync(dir, { recursive: true });
    durable.writeJson(KEY_FILE(dir), made);
    return made;
  }

  function handle(message) {
    try {
      if (message.type === "standby-start") {
        send({ type: "standby-key", publicKey: keys().publicKey });
      } else if (message.type === "standby-copy") {
        const copy = decrypt(keys().privateKey, message.box || {});
        if (!usable(copy)) throw new Error("it isn't complete");
        const old = durable.readJson(COPY_FILE(dir));
        const at = Date.now();
        durable.writeJson(COPY_FILE(dir), Object.assign(copy, { at, website: website() }));
        durable.writeJson(statusFile, { at, serverId: copy.serverId, from: (copy.from && copy.from.name) || "", website: website() });
        if (!old) log("This computer is now the standby main computer: it keeps a copy of the main computer's settings.");
        send({ type: "standby-saved", at });
      } else if (message.type === "standby-off") {
        // Only the website the copy came from may take it away.
        const copy = durable.readJson(COPY_FILE(dir));
        if (copy && copy.serverId === message.serverId) {
          for (const file of [COPY_FILE(dir), KEY_FILE(dir), statusFile]) durable.removeJson(file);
          log("This computer is no longer the standby main computer.");
        }
        send({ type: "standby-removed" });
      }
    } catch (err) {
      log("The standby copy couldn't be saved: " + err.message);
    }
  }

  return { handle };
}

module.exports = { encrypt, decrypt, keyPrint, keeper, usable, COPY_FILE, KEY_FILE };
