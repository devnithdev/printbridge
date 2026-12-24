// Remote printing ("the fax"): a few chosen people print to the office
// printers from anywhere, with a personal code.
//
// The people send files to PrintBridge's online drop page (relay/worker.js,
// a free Cloudflare Worker). This main computer collects them every ~20
// seconds - it reaches out; nothing on the internet can reach in - unlocks
// them (only this computer has the private key the files were locked with,
// in the sender's browser), turns them into a PDF if needed, and prints them
// like any other job. The sender's page shows what happened.
//
// Kept in remote.json, next to the website's list of printers:
//   relayUrl, token    the drop page, and this office's secret for it
//   privateKey         unlocks the files (never leaves this computer)
//   people             name, the SHA-256 of their code (the code itself is
//                      shown once, when made, and never stored), which
//                      printers they may use, a daily limit, whether their
//                      printouts wait for someone here to press Print
//   pending            printouts waiting for that approval
//   log                the last 100 remote printouts (who, what, where, result)
//
// Managing the people (and connecting the page) is only possible on this
// computer itself: the Printers & setup page is open to everyone on the
// office network, and a guest must never be able to give themselves a code.

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const https = require("https");
const crypto = require("crypto");
const durable = require("../../agent/lib/durable");

const POLL_MS = parseInt(process.env.OP_REMOTE_POLL_MS, 10) || 20000;
const ALIVE_EVERY_MS = 10 * 60 * 1000; // one KV write each: the free plan has 1,000 a day for the whole account
const FULL_EVERY_MS = 10 * 60 * 1000;
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O, 1/I/L
const ALLOWED = /\.(pdf|docx?|xlsx?|xlsm|pptx?|odt|ods|odp|rtf|txt|csv|png|jpe?g|gif|bmp|tiff?|webp)$/i;

let FILE = "";
let deps = null; // { db, jobs, agents, readyToPrint, uploadDir, log }
let state = null;
let timer = null;
let busy = false;
let lastAlive = 0;
let lastFull = 0;
let lastConfigSig = "";
let lastError = "";
let lastPollOk = 0;

// --- the lock ---------------------------------------------------------------------------------
// Seeing or changing the people, their limits and the drop page needs the
// lock code, even on the main computer itself. It starts locked, locks again
// after 30 minutes and whenever the website restarts. Only a fingerprint of
// the code is kept (scrypt), never the code. Waiting printouts can still be
// approved while it is locked.
const LOCK_SALT = "printbridge-remote-lock-v1";
const DEFAULT_LOCK = "1a692c9b624f0a2a94c5e92880c7cf8a1966d15966c6e6768af03bc6590f4cfe";
const UNLOCK_MINUTES = 30;
let unlockedUntil = 0;
let wrongTries = [];
const lockPrint = (code) => crypto.scryptSync(normal(code), LOCK_SALT, 32, { N: 16384, r: 8, p: 1 }).toString("hex");

function isLocked() {
  return Date.now() >= unlockedUntil;
}
function unlockSettings(code) {
  const now = Date.now();
  wrongTries = wrongTries.filter((t) => now - t < 15 * 60 * 1000);
  if (wrongTries.length >= 5) {
    const e = new Error("Too many wrong codes. Try again in 15 minutes."); e.status = 429; throw e;
  }
  const want = Buffer.from((state && state.lockHash) || DEFAULT_LOCK, "hex");
  const got = Buffer.from(lockPrint(code), "hex");
  if (!normal(code) || got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
    wrongTries.push(now);
    const e = new Error("That isn't the lock code."); e.status = 403; throw e;
  }
  wrongTries = [];
  unlockedUntil = now + UNLOCK_MINUTES * 60 * 1000;
}
function lockSettings() {
  unlockedUntil = 0;
}

const blank = () => ({ relayUrl: "", token: "", privateKey: "", publicKey: "", people: [], pending: [], log: [], tracking: [], handled: {} });

function load() {
  state = Object.assign(blank(), durable.readJson(FILE) || {});
}
function save() {
  try { durable.writeJson(FILE, state); } catch (err) { deps.log("Remote printing: couldn't save (" + err.message + ")"); }
}

// --- codes ------------------------------------------------------------------------------

function newCode() {
  const chars = Array.from(crypto.randomBytes(12), (b) => ALPHABET[b % ALPHABET.length]).join("");
  return "PB-" + chars.slice(0, 4) + "-" + chars.slice(4, 8) + "-" + chars.slice(8, 12);
}
// The same as the drop page: ignore case, spaces and dashes.
const normal = (code) => String(code || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const hashCode = (code) => crypto.createHash("sha256").update(normal(code)).digest("hex");

// --- talking to the drop page ---------------------------------------------------------------

function request(method, urlPath, body, opts) {
  opts = opts || {};
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(urlPath, state.relayUrl); } catch (err) { return reject(new Error("The drop page's address isn't right.")); }
    const lib = u.protocol === "https:" ? https : http;
    const data = body == null ? null : Buffer.from(JSON.stringify(body));
    const headers = { "User-Agent": "PrintBridge", Accept: "*/*" };
    if (data) { headers["Content-Type"] = "application/json"; headers["Content-Length"] = data.length; }
    const token = opts.token || state.token;
    if (token) headers.Authorization = "Bearer " + token;
    const req = lib.request(u, { method, headers, timeout: opts.timeoutMs || 30000 }, (res) => {
      const chunks = [];
      let size = 0;
      res.on("data", (c) => { size += c.length; if (size > 30 * 1024 * 1024) req.destroy(new Error("too big")); else chunks.push(c); });
      res.on("end", () => {
        const buf = Buffer.concat(chunks);
        if (opts.raw && res.statusCode === 200) return resolve(buf);
        let json = {};
        try { json = JSON.parse(buf.toString("utf8") || "{}"); } catch (err) { /* not JSON */ }
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(json);
        const e = new Error(json.error || "The drop page answered " + res.statusCode + ".");
        e.status = res.statusCode;
        reject(e);
      });
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("The drop page didn't answer.")));
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

const connected = () => !!(state && state.relayUrl && state.token && state.privateKey);

function printerNames() {
  const names = deps.db.printers.filter((p) => !p.hidden).map((p) => p.displayName || p.name);
  return [...new Set(names)].sort();
}

// What the drop page needs to know. Sent again whenever it changes.
function configBody() {
  return {
    name: os.hostname(),
    publicKey: state.publicKey,
    printers: printerNames(),
    people: state.people.map((p) => ({
      id: p.id, hash: p.codeHash, name: p.name,
      printers: p.printers && p.printers.length ? p.printers : null,
      dailyLimit: p.dailyLimit || 0, active: p.active !== false,
    })),
  };
}

async function pushConfig(force) {
  if (!connected()) return;
  const body = configBody();
  const sig = crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
  if (!force && sig === lastConfigSig) return;
  await request("PUT", "/office/config", body);
  lastConfigSig = sig;
}

// --- unlocking a file -------------------------------------------------------------------------

function unlock(job, blob) {
  const key = crypto.privateDecrypt(
    { key: state.privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    Buffer.from(job.key, "base64")
  );
  const iv = Buffer.from(job.iv, "base64");
  if (blob.length < 20) throw new Error("The file is empty.");
  const tag = blob.subarray(blob.length - 16);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(blob.subarray(0, blob.length - 16)), decipher.final()]);
  const headerLength = plain.readUInt32BE(0);
  if (headerLength > 4096) throw new Error("The file's details aren't readable.");
  const header = JSON.parse(plain.subarray(4, 4 + headerLength).toString("utf8"));
  if (!header || typeof header !== "object") throw new Error("The file's details aren't readable.");
  return { header, data: plain.subarray(4 + headerLength) };
}

// A plain, safe file name (no folders, no odd characters), keeping the extension.
function safeName(name) {
  const base = path.basename(String(name || "Printout.pdf")).replace(/[^\w .()-]/g, "_").slice(-120);
  return ALLOWED.test(base) ? base : base + ".pdf";
}

// --- the log ------------------------------------------------------------------------------------

function addLog(entry) {
  state.log.unshift(Object.assign({ at: Date.now() }, entry));
  state.log = state.log.slice(0, 100);
}
function updateLog(relayId, changes) {
  const e = state.log.find((x) => x.relayId === relayId);
  if (e) Object.assign(e, changes);
}

async function report(relayId, status, message, collected) {
  try {
    await request("POST", "/office/jobs/" + relayId + "/status", { status, message: message || "", collected: !!collected });
  } catch (err) {
    if (err.status !== 404) throw err;
  }
}

// --- printing one remote job --------------------------------------------------------------------

// Any computer in the office can join and report a printer with any name, so
// a same-named printer on a newer computer never takes a printout meant for
// the one that has been here longest.
function findPrinter(name) {
  const added = (p) => (deps.db.agents.find((a) => a.id === p.agentId) || {}).createdAt || 0;
  const usable = deps.db.printers.filter((p) => !p.hidden && !p.broken);
  const oldest = (list) => list.sort((a, b) => added(a) - added(b))[0] || null;
  // The name people were shown first; the printer's own name too, so a list saved before a rename keeps working.
  return oldest(usable.filter((p) => p.displayName === name)) || oldest(usable.filter((p) => p.name === name));
}

// Turns an unlocked file into a print job. Returns the job.
async function printFile(entry, filePath) {
  const printer = findPrinter(entry.printer);
  if (!printer || !deps.agents.canPrintTo(printer)) throw new Error("The printer \"" + entry.printer + "\" isn't available at the office right now.");
  const storedPath = await deps.readyToPrint({ path: filePath, originalname: entry.fileName });
  const options = deps.jobs.cleanOptions({ copies: entry.copies, color: entry.color, sides: entry.sides });
  const job = deps.jobs.createJob({
    deviceId: "remote:" + entry.personId,
    label: "Remote: " + entry.person,
    file: { originalName: entry.fileName, storedPath },
    printer,
    options,
    allowFailover: false,
  });
  deps.jobs.dispatch(job);
  state.tracking.push({ jobId: job.id, relayId: entry.relayId });
  return job;
}

async function collect(job) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(job.id))) throw new Error("bad job id");
  const person = state.people.find((p) => p.id === job.personId && p.codeHash === job.hash);
  const base = { relayId: job.id, person: job.person, personId: job.personId, printer: job.printer, fileName: safeName(job.name) };
  if (!person || person.active === false) {
    addLog(Object.assign(base, { result: "rejected", message: "This code has been switched off." }));
    await report(job.id, "rejected", "This code has been switched off.", true).catch(() => {});
    return;
  }
  const blob = await request("GET", "/office/jobs/" + job.id + "/file", null, { raw: true, timeoutMs: 120000 });
  let unlocked;
  try {
    unlocked = unlock(job, blob);
  } catch (err) {
    addLog(Object.assign(base, { result: "failed", message: "The file couldn't be unlocked at the office. Send it again." }));
    await report(job.id, "failed", "The file couldn't be unlocked at the office. Send it again.", true).catch(() => {});
    return;
  }
  const fileName = safeName(unlocked.header.name || job.name);
  const tmp = path.join(deps.uploadDir, "remote-" + job.id + path.extname(fileName).toLowerCase());
  fs.writeFileSync(tmp, unlocked.data);
  const entry = {
    relayId: job.id, personId: person.id, person: person.name, printer: job.printer,
    copies: job.copies, color: job.color, sides: job.sides, fileName, filePath: tmp, at: job.at || Date.now(),
  };
  if (person.hold) {
    entry.heldAt = Date.now(); // the hour is counted from when it started waiting here, not from the upload
    state.pending.push(entry);
    addLog(Object.assign(base, { fileName, result: "held" }));
    save();
    await report(job.id, "held", "", true).catch(() => {});
    return;
  }
  addLog(Object.assign(base, { fileName, result: "printing" }));
  try {
    await printFile(entry, tmp);
    save();
    await report(job.id, "printing", "", true).catch(() => {});
  } catch (err) {
    fs.unlink(tmp, () => {});
    updateLog(job.id, { result: "failed", message: err.message });
    save();
    await report(job.id, "failed", err.message, true).catch(() => {});
  }
}

// Jobs printed from here: tell the sender when each one is done.
async function reportFinished() {
  const keep = [];
  for (const t of state.tracking) {
    // Taken over from another computer (see exportState): that job isn't here.
    if (t.lost) {
      try {
        const message = "The office moved to its standby computer before this printed. Send it again.";
        await report(t.relayId, "failed", message, false);
        updateLog(t.relayId, { result: "failed", message });
      } catch (err) { keep.push(t); }
      continue;
    }
    const job = deps.db.jobs.find((j) => j.id === t.jobId);
    if (!job) continue;
    if (job.status === "done" || job.status === "failed" || job.status === "cancelled") {
      const status = job.status === "done" ? "done" : "failed";
      const message = job.status === "done" ? "" : job.statusMessage || "The printer couldn't print it.";
      try {
        await report(t.relayId, status, message, false);
        updateLog(t.relayId, { result: status, message: status === "done" ? "" : message });
      } catch (err) { keep.push(t); }
    } else {
      keep.push(t);
    }
  }
  if (keep.length !== state.tracking.length) { state.tracking = keep; save(); }
}

async function poll() {
  if (busy || !connected()) return;
  busy = true;
  try {
    await pushConfig(false);
    const now = Date.now();
    const alive = now - lastAlive > ALIVE_EVERY_MS;
    const full = now - lastFull > FULL_EVERY_MS;
    const res = await request("GET", "/office/queue" + (alive || full ? "?" + [alive ? "alive=1" : "", full ? "full=1" : ""].filter(Boolean).join("&") : ""));
    if (alive) lastAlive = now;
    if (full) lastFull = now;
    // A job already handled can still be listed for a minute (the online
    // store catches up slowly): it is only told "collected" again, with how it
    // is going now (not how it was when collected, which would undo "done").
    for (const job of res.jobs || []) {
      if (!job || typeof job !== "object") continue;
      if (state.handled[job.id]) {
        const e = state.log.find((x) => x.relayId === job.id) || { result: state.handled[job.id] };
        await report(job.id, e.result === "expired" ? "failed" : e.result, e.message, true).catch(() => {});
        continue;
      }
      try {
        await collect(job);
      } catch (err) {
        deps.log("Remote printing: couldn't collect a job (" + err.message + ")");
        continue;
      }
      state.handled[job.id] = (state.log.find((x) => x.relayId === job.id) || {}).result || "received";
    }
    // Forget handled ids after a day.
    const cutoff = now - 24 * 3600 * 1000;
    for (const id of Object.keys(state.handled)) {
      const e = state.log.find((x) => x.relayId === id);
      if (!e || e.at < cutoff) delete state.handled[id];
    }
    await reportFinished();
    save();
    lastError = "";
    lastPollOk = now;
  } catch (err) {
    lastError = err.message;
    if (err.status === 401) lastError = "The drop page no longer recognises this office. Connect it again.";
  } finally {
    busy = false;
  }
}

// --- what the Printers & setup page uses ---------------------------------------------------------

function publicPerson(p) {
  return {
    id: p.id, name: p.name, printers: p.printers || [], dailyLimit: p.dailyLimit || 0,
    hold: !!p.hold, active: p.active !== false, createdAt: p.createdAt, hint: p.hint || "",
  };
}

function status() {
  const locked = isLocked();
  const s = {
    locked,
    unlockedUntil: locked ? 0 : unlockedUntil,
    connected: connected(),
    relayUrl: state.relayUrl,
    online: connected() && Date.now() - lastPollOk < 3 * POLL_MS,
    lastError,
    people: state.people.map(publicPerson),
    pending: state.pending.map((e) => ({ id: e.relayId, person: e.person, fileName: e.fileName, printer: e.printer, copies: e.copies, at: e.at })),
    log: state.log.slice(0, 30),
    printers: printerNames(),
  };
  if (locked) { delete s.people; delete s.log; delete s.relayUrl; }
  return s;
}

async function connect(relayUrl, claim) {
  let url;
  try { url = new URL(String(relayUrl || "").trim()); } catch (err) { throw new Error("Type the drop page's address, like https://printbridge.yourname.workers.dev"); }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(url.hostname))) {
    throw new Error("The drop page's address must start with https://");
  }
  const token = crypto.randomBytes(32).toString("base64url");
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
  const previous = Object.assign({}, state);
  state.relayUrl = url.origin;
  try {
    // A page this office already uses accepts its old secret to pair again.
    await request("POST", "/office/claim", { claim: String(claim || ""), token }, { token: previous.relayUrl === url.origin ? previous.token : "" });
  } catch (err) {
    Object.assign(state, previous);
    throw err;
  }
  state.token = token;
  state.privateKey = privateKey.export({ type: "pkcs8", format: "pem" });
  state.publicKey = publicKey.export({ type: "spki", format: "der" }).toString("base64");
  save();
  lastConfigSig = "";
  await pushConfig(true);
  setTimeout(poll, 500);
}

function disconnect() {
  state.relayUrl = ""; state.token = ""; state.privateKey = ""; state.publicKey = "";
  save();
}

function cleanPerson(input, existing) {
  const p = existing || { id: "rp_" + crypto.randomBytes(6).toString("hex"), createdAt: Date.now() };
  if (input.name !== undefined) p.name = String(input.name || "").trim().slice(0, 60) || "Someone";
  if (input.printers !== undefined) p.printers = Array.isArray(input.printers) ? input.printers.map((n) => String(n).slice(0, 120)).slice(0, 50) : [];
  if (input.dailyLimit !== undefined) p.dailyLimit = Math.max(0, Math.min(500, parseInt(input.dailyLimit, 10) || 0));
  if (input.hold !== undefined) p.hold = !!input.hold;
  if (input.active !== undefined) p.active = !!input.active;
  return p;
}

// Adds a person. Returns their code - the only time it is ever shown.
async function addPerson(input) {
  const p = cleanPerson(Object.assign({ name: "" }, input));
  const code = newCode();
  p.codeHash = hashCode(code);
  p.hint = code.slice(-4);
  if (p.active === undefined) p.active = true;
  state.people.push(p);
  save();
  await pushConfig(true).catch(() => {});
  return { person: publicPerson(p), code };
}

// A printer was renamed: lists saved with the name people were shown before, and
// printouts waiting for approval, follow it to the new name.
async function renamePrinter(from, to) {
  if (!state || !from || !to || from === to) return;
  let changed = false;
  for (const p of state.people) {
    if (!Array.isArray(p.printers) || !p.printers.includes(from)) continue;
    p.printers = [...new Set(p.printers.map((n) => (n === from ? to : n)))];
    changed = true;
  }
  for (const e of state.pending) if (e.printer === from) { e.printer = to; changed = true; }
  if (!changed) return;
  save();
  await pushConfig(true).catch(() => {});
}

async function updatePerson(id, input) {
  const p = state.people.find((x) => x.id === id);
  if (!p) throw new Error("That person isn't on the list any more.");
  cleanPerson(input || {}, p);
  save();
  await pushConfig(true).catch(() => {});
  return publicPerson(p);
}

async function newCodeFor(id) {
  const p = state.people.find((x) => x.id === id);
  if (!p) throw new Error("That person isn't on the list any more.");
  const code = newCode();
  p.codeHash = hashCode(code);
  p.hint = code.slice(-4);
  save();
  await pushConfig(true).catch(() => {});
  return { person: publicPerson(p), code };
}

async function removePerson(id) {
  state.people = state.people.filter((x) => x.id !== id);
  save();
  await pushConfig(true).catch(() => {});
}

async function approve(relayId, printerName) {
  const entry = state.pending.find((e) => e.relayId === relayId);
  if (!entry) throw new Error("That printout isn't waiting any more.");
  if (printerName) entry.printer = String(printerName);
  // Taken off the list first, so a second approval can't print it twice.
  state.pending = state.pending.filter((e) => e !== entry);
  try {
    if (!fs.existsSync(entry.filePath)) throw new Error("That printout's file has expired. Ask them to send it again.");
    await printFile(entry, entry.filePath);
  } catch (err) {
    if (fs.existsSync(entry.filePath)) {
      state.pending.push(entry); // e.g. the printer is off: it can be approved again
    } else {
      updateLog(relayId, { result: "failed", message: err.message });
      save();
      report(relayId, "failed", err.message, false).catch(() => {});
    }
    throw err;
  }
  updateLog(relayId, { result: "printing", printer: entry.printer });
  save();
  report(relayId, "printing", "", false).catch(() => {});
}

function reject(relayId) {
  const entry = state.pending.find((e) => e.relayId === relayId);
  if (!entry) return;
  state.pending = state.pending.filter((e) => e !== entry);
  fs.unlink(entry.filePath, () => {});
  updateLog(relayId, { result: "rejected" });
  save();
  report(relayId, "rejected", "", false).catch(() => {});
}

// A printout nobody approved within an hour is thrown away, like everything
// else that waits that long.
const MAX_WAIT_MS = 60 * 60 * 1000;
function expireOld(now = Date.now()) {
  if (!state) return; // printing from anywhere not started
  for (const e of state.pending) if (!e.heldAt) e.heldAt = now; // from before heldAt existed: counted from now
  const old = state.pending.filter((e) => e.heldAt < now - MAX_WAIT_MS);
  if (!old.length) return;
  state.pending = state.pending.filter((e) => !old.includes(e));
  for (const entry of old) {
    fs.unlink(entry.filePath, () => {});
    updateLog(entry.relayId, { result: "expired" });
    report(entry.relayId, "failed", "Nobody approved it within an hour, so it wasn't printed. Send it again.", false).catch(() => {});
  }
  save();
}

function start(options) {
  deps = options;
  FILE = options.file;
  load();
  if (timer) clearInterval(timer);
  timer = setInterval(() => { poll().catch(() => {}); }, POLL_MS);
  if (timer.unref) timer.unref();
  setTimeout(() => { poll().catch(() => {}); }, 3000);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

function pendingFiles() {
  return state.pending.map((e) => path.basename(e.filePath));
}

// For the standby computer: everything, except that printouts still waiting or
// printing here are only listed, so their senders can be told to send them again.
function exportState() {
  const copy = JSON.parse(JSON.stringify(state || blank()));
  copy.tracking = copy.pending.concat(copy.tracking).map((e) => ({ relayId: e.relayId, lost: true }));
  copy.pending = [];
  return copy;
}

module.exports = { exportState, renamePrinter, findPrinter, expireOld, pendingFiles, isLocked, unlockSettings, lockSettings, start, stop, poll, status, connect, disconnect, addPerson, updatePerson, newCodeFor, removePerson, approve, reject, hashCode, newCode };
