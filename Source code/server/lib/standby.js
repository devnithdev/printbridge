// The main computer's side of the standby computer (see
// agent/lib/standbycopy.js): which printer computer it is, and sending it a
// fresh copy of the settings whenever they change.

const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { db, save, DATA_FILE } = require("./store");
const durable = require("../../agent/lib/durable");
const { encrypt, keyPrint } = require("../../agent/lib/standbycopy");

const TICK_MS = parseInt(process.env.OP_STANDBY_TICK_MS, 10) || 15000;
const REFRESH_MS = 5 * 60 * 1000;

let deps = null; // { agents, remote, claimAt, port }
let publicKey = null; // the chosen computer's, while it is connected
let sentHash = "";
let sentAt = 0;
let wrongKey = false;

const chosen = (agentId) => !!db.standby && db.standby.agentId === agentId;

// Everything needed to carry on as this website. No print jobs, bucket files or
// calls for help. (Times that change all the day are left out, so an unchanged
// office isn't sent again every few seconds.)
function bundle() {
  const without = (list, key) => list.map((item) => Object.assign({}, item, { [key]: undefined }));
  const address = deps.address();
  return {
    serverId: db.serverId,
    claimAt: deps.claimAt(),
    from: { name: os.hostname(), address },
    db: {
      serverId: db.serverId,
      agents: without(db.agents, "lastSeenAt"),
      printers: without(db.printers, "updatedAt"),
      printerSettings: db.printerSettings || {},
      itContact: db.itContact || null,
      itContactSetupAt: db.itContactSetupAt || 0,
    },
    printerSettingsFile: durable.readJson(path.join(path.dirname(DATA_FILE), "printer-settings.json")) || {},
    remote: deps.remote.exportState(),
  };
}

function push(force) {
  if (!db.standby || !publicKey) return;
  const copy = bundle();
  const hash = crypto.createHash("sha256").update(JSON.stringify(copy)).digest("hex");
  if (!force && hash === sentHash && Date.now() - sentAt < REFRESH_MS) return;
  if (deps.agents.sendToAgent(db.standby.agentId, { type: "standby-copy", box: encrypt(publicKey, copy) })) {
    sentHash = hash;
    sentAt = Date.now();
  }
}

function sendOff(agentId) {
  deps.agents.sendToAgent(agentId, { type: "standby-off", serverId: db.serverId });
}

function greet(agentId) {
  if (chosen(agentId)) {
    publicKey = null;
    const address = deps.agents.addressOf(agentId);
    if (address && address !== db.standby.address) { db.standby.address = address; save(); }
    deps.agents.sendToAgent(agentId, { type: "standby-start" });
  } else if ((db.standbyOff || []).includes(agentId)) {
    sendOff(agentId);
  }
}

function onMessage(agentId, message) {
  if (message.type === "standby-removed") {
    db.standbyOff = (db.standbyOff || []).filter((id) => id !== agentId);
    save();
    return;
  }
  if (!chosen(agentId)) return;
  if (message.type === "standby-key") {
    if (typeof message.publicKey !== "string" || message.publicKey.length > 2000) return;
    // The first key this computer shows is the one that counts: another one
    // (someone else using its connection, or its folder wiped) gets nothing
    // until the standby is chosen again here.
    const print = keyPrint(message.publicKey);
    if (!db.standby.keyPrint) { db.standby.keyPrint = print; save(); }
    wrongKey = db.standby.keyPrint !== print;
    publicKey = wrongKey ? null : message.publicKey;
    try { push(true); } catch (err) { console.log("Couldn't send the standby copy: " + err.message); }
  } else if (message.type === "standby-saved") {
    // Kept, so a restart (or the standby being off) doesn't say there is no copy.
    db.standby.copiedAt = Date.now();
    save();
  }
}

// Chooses the standby computer, or none (agentId null).
function choose(agentId) {
  const before = db.standby && db.standby.agentId;
  let off = (db.standbyOff || []).filter((id) => id !== agentId);
  if (before && before !== agentId) off = off.filter((id) => id !== before).concat(before).slice(-20);
  db.standbyOff = off;
  db.standby = agentId ? { agentId, keyPrint: "", address: deps.agents.addressOf(agentId), chosenAt: Date.now() } : null;
  publicKey = null;
  sentHash = "";
  wrongKey = false;
  save();
  if (before && before !== agentId) sendOff(before);
  if (agentId) greet(agentId);
}

// For Printers & setup.
function status(agentId) {
  if (!chosen(agentId)) return null;
  return {
    copiedAt: db.standby.copiedAt || 0,
    problem: wrongKey ? "Its key has changed, so nothing is being copied. Press Stop, then Make standby again." : "",
  };
}

// For the wall sign and the print page.
function where() {
  if (!db.standby || !db.standby.address) return null;
  const agent = db.agents.find((a) => a.id === db.standby.agentId);
  return agent ? { name: agent.name, url: "http://" + db.standby.address + ":" + deps.port } : null;
}

function start(options) {
  deps = options;
  deps.agents.events.on("agent-online", greet);
  deps.agents.events.on("agent-offline", (agentId) => { if (chosen(agentId)) publicKey = null; });
  deps.agents.events.on("standby", onMessage);
  setInterval(() => {
    try { push(false); } catch (err) { console.log("Couldn't send the standby copy: " + err.message); }
  }, TICK_MS).unref();
}

module.exports = { start, choose, status, where, bundle };
