// The standby main computer: only the main computer chooses it; it gets a copy of the settings that nobody else can
// read; "Make this the main computer" turns that copy into a website with the same id, which the other computers'
// connections still work with; saying no, or anything going wrong, changes nothing.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), http = require("http"), crypto = require("crypto"), { fork } = require("child_process");
const ROOT = path.join(__dirname, "..");
const NODE_PATH = [path.join(ROOT, "agent", "node_modules"), path.join(ROOT, "server", "node_modules"), process.env.NODE_PATH || ""].join(path.delimiter);
const PORT = 3727, PORT2 = 3728;
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(50); } return null; };

const home = fs.mkdtempSync(path.join(os.tmpdir(), "pbsb-"));
process.env.OP_DATA_DIR = path.join(home, "standby-pc");
const copies = require(ROOT + "/agent/lib/standbycopy");
const { onePerWebsite } = require(ROOT + "/agent/lib/find");
const P = require(ROOT + "/desktop/lib/paths");
const takeover = require(ROOT + "/desktop/lib/takeover");
const WebSocket = require(path.join(ROOT, "agent", "node_modules", "ws"));

// ---- the lock on the copy
const pair = () => crypto.generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const a = pair(), b = pair();
const box = copies.encrypt(a.publicKey, { secret: "office-secret" });
ok(copies.decrypt(a.privateKey, box).secret === "office-secret" && !Buffer.from(box.data, "base64").toString("latin1").includes("office-secret"), "the copy is unreadable on the way");
assert.throws(() => copies.decrypt(b.privateKey, box));
assert.throws(() => copies.decrypt(a.privateKey, Object.assign({}, box, { data: Buffer.from("changed").toString("base64") })));
ok(true, "another computer's key, or a changed copy, opens nothing");

// ---- which answer wins
const one = onePerWebsite([{ id: "srv_a", claimAt: 5, host: "old" }, { id: "srv_a", claimAt: 9, host: "standby" }, { id: "srv_b", claimAt: 0, host: "b" }, { id: "srv_b", claimAt: 0, host: "b2" }]);
ok(one.map((f) => f.host).join() === "standby,b", "of two answers for one website, the later claim wins; otherwise the first");

// ---- a real main computer
const webDir = path.join(home, "main");
fs.mkdirSync(webDir);
fs.writeFileSync(path.join(webDir, "claim.json"), JSON.stringify({ at: Date.now() + 60000 })); // its clock is ahead
fs.writeFileSync(path.join(webDir, "remote.json"), JSON.stringify({ relayUrl: "", token: "office-secret", privateKey: "PRIVATE", publicKey: "P", people: [{ id: "pe1", name: "Amara", printers: [] }], pending: [{ relayId: "r1" }], tracking: [{ jobId: "j", relayId: "r2" }], log: [], handled: {} }));
const web = (dir, port) => fork(path.join(ROOT, "server", "server.js"), [], { silent: true, env: Object.assign({}, process.env, { NODE_PATH, PORT: String(port), PRINT_DATA_DIR: dir, PRINT_UPLOAD_DIR: path.join(dir, "up"), NO_DISCOVERY: "1", OP_STANDBY_TICK_MS: "200" }) });
const call = (port, method, route, body, host) => new Promise((resolve, reject) => {
  const data = body ? JSON.stringify(body) : "";
  const headers = body ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {};
  if (host) headers.host = host;
  const r = http.request({ host: "127.0.0.1", port, method, path: route, headers }, (res) => { let t = ""; res.on("data", (d) => (t += d)); res.on("end", () => { let json = null; try { json = JSON.parse(t); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json }); }); });
  r.on("error", reject);
  r.end(data);
});
const up = (port) => waitFor(() => call(port, "GET", "/api/office-printing").catch(() => null), 15000);

// A printer computer as agent.js behaves: says hello, hands standby messages to the keeper.
function computer(port, token, { standby, dir, address = "127.0.0.1", printers = [] }) {
  const c = { got: [], wire: "" };
  const ws = (c.ws = new WebSocket("ws://" + address + ":" + port + "/agent"));
  const keeper = dir && copies.keeper({ dir, statusFile: path.join(dir, "status.json"), send: (m) => ws.send(JSON.stringify(m)), website: () => "http://127.0.0.1:" + port, log: () => {} });
  ws.on("open", () => ws.send(JSON.stringify({ type: "hello", token, platform: "win32 10", standby, printers })));
  ws.on("message", (raw) => { const m = JSON.parse(raw); c.got.push(m.type); c.wire += raw; if (keeper && String(m.type).startsWith("standby-")) keeper.handle(m); });
  c.has = (type) => waitFor(() => c.got.includes(type));
  return c;
}

(async () => {
  let server = web(webDir, PORT), second = null;
  const open = [];
  try {
    await up(PORT);
    const add = async (name) => (await call(PORT, "POST", "/api/manage/computers", { name })).json;
    const spare = await add("Spare PC"), old = await add("Old PC");
    const lan = Object.values(os.networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254"));
    const keep = path.join(home, "keep");
    let pc = computer(PORT, spare.token, { standby: true, dir: keep, address: lan ? lan.address : "127.0.0.1", printers: [{ name: "Canon", capabilities: null }] });
    const other = computer(PORT, old.token, { standby: false });
    open.push(pc, other);
    await pc.has("welcome"); await other.has("welcome");
    const printer = (await call(PORT, "GET", "/api/manage/printers")).json[0];
    await call(PORT, "POST", "/api/manage/printers/" + printer.id + "/rename", { name: "Front desk laser" });

    const choose = (id, host) => call(PORT, "POST", "/api/manage/computers/" + id + "/standby", { on: true }, host);
    ok((await choose(spare.computer.id, "192.168.1.20:" + PORT)).status === 403, "another computer can't choose the standby");
    ok((await choose(old.computer.id)).status === 400, "a computer that can't keep a copy can't be chosen");
    await sleep(300);
    ok(!pc.got.includes("standby-copy"), "nothing is sent before a standby is chosen");
    ok((await choose(spare.computer.id)).status === 200, "the main computer chooses it");
    const copyFile = copies.COPY_FILE(keep);
    const read = () => { try { return JSON.parse(fs.readFileSync(copyFile, "utf8")); } catch (e) { return null; } };
    let copy = await waitFor(read, 20000);
    ok(copy && copy.db.agents.length === 2 && copy.db.itContact === null && !("jobs" in copy.db) && !("helpAlerts" in copy.db), "it keeps the computers and settings, no print jobs or calls for help");
    ok(!pc.wire.includes("office-secret") && !pc.wire.includes("Front desk laser") && !other.got.includes("standby-copy"), "nobody else gets it, and it can't be read on the way");
    ok(copy.remote.token === "office-secret" && copy.remote.pending.length === 0 && copy.remote.tracking.map((t) => t.relayId + t.lost).join() === "r1true,r2true", "remote printing comes along; waiting printouts are only listed as lost");
    ok(await waitFor(async () => (await call(PORT, "GET", "/api/manage/computers")).json.find((c) => c.id === spare.computer.id).standby.copiedAt > 0), "Printers & setup shows when it was copied");
    if (lan) ok((await call(PORT, "GET", "/api/where")).json.standby.url === "http://" + lan.address + ":" + PORT, "the sign gets the standby's address");

    await call(PORT, "POST", "/api/manage/it-contact", { phone: "+94771234567" });
    ok(await waitFor(() => read().db.itContact), "a changed setting is copied again");
    copy = read();

    pc.ws.close();
    const stranger = computer(PORT, spare.token, { standby: true, dir: path.join(home, "stranger") });
    open.push(stranger);
    await stranger.has("standby-start");
    ok(await waitFor(async () => /key has changed/.test(((await call(PORT, "GET", "/api/manage/computers")).json.find((c) => c.id === spare.computer.id).standby || {}).problem)) && !stranger.got.includes("standby-copy"), "a different key gets nothing, and the page says so");
    stranger.ws.close();

    // A website that isn't the copy's own can't take the copy away.
    copies.keeper({ dir: keep, statusFile: path.join(keep, "status.json"), send: () => {}, website: () => "", log: () => {} }).handle({ type: "standby-off", serverId: "srv_ffffffffffff" });
    ok(read(), "another website can't remove the copy");
    pc = computer(PORT, spare.token, { standby: true, dir: keep });
    open.push(pc);
    await pc.has("welcome");
    await call(PORT, "POST", "/api/manage/computers/" + spare.computer.id + "/standby", { on: false });
    ok(await waitFor(() => !read()), "when the main computer stops using it, the copy is removed");
    server.kill();

    // ---- taking over
    P.ensureDirs();
    P.writeSettings({ role: "printer", name: "Spare PC", server: "" });
    const file = copies.COPY_FILE(P.WEBSITE_DIR);
    const said = [];
    const deps = (more) => Object.assign({ say: async (t) => said.push(t), ask: async () => true, findMain: async () => null, restart: async () => ({ up: true, firewall: true }), open: async () => {}, hasOffice: () => true }, more);
    ok((await takeover.run(deps())) === false && /isn't the standby/.test(said.pop()), "without a copy, nothing happens");
    P.writeJson(file, copy);
    fs.writeFileSync(path.join(P.WEBSITE_DIR, "db.json"), '{"mine":"old"}');
    let question = "";
    ok((await takeover.run(deps({ ask: async (t) => { question = t; return false; }, findMain: async () => ({}) }))) === false && /still working/.test(question) && P.readSettings().role === "printer" && fs.existsSync(file), "a running main computer gets the stronger warning; No changes nothing");

    const configure = require(ROOT + "/desktop/lib/configure");
    const real = configure.applyChoices;
    configure.applyChoices = async () => { throw new Error("disk full"); };
    ok((await takeover.run(deps())) === false && /left as it was/.test(said.pop()) && fs.readFileSync(path.join(P.WEBSITE_DIR, "db.json"), "utf8") === '{"mine":"old"}' && !fs.existsSync(path.join(P.WEBSITE_DIR, "remote.json")) && P.readSettings().role === "printer" && fs.existsSync(file), "a failure half-way puts everything back");
    configure.applyChoices = real;
    // Even a file that can't be moved aside stops it without losing the ones not yet moved.
    fs.writeFileSync(path.join(P.WEBSITE_DIR, "remote.json"), '{"mine":"remote"}');
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => { if (/website-id|db\.json\.bak/.test(String(to)) || (String(to).includes("before-takeover") && String(from).endsWith("db.json"))) throw new Error("in use"); return rename(from, to); };
    const failed = await takeover.run(deps());
    fs.renameSync = rename;
    ok(failed === false && fs.readFileSync(path.join(P.WEBSITE_DIR, "remote.json"), "utf8") === '{"mine":"remote"}' && fs.readFileSync(path.join(P.WEBSITE_DIR, "db.json"), "utf8") === '{"mine":"old"}', "a file that can't be moved aside: nothing is lost");
    fs.rmSync(path.join(P.WEBSITE_DIR, "remote.json"));

    // Setup pointing it at another main computer throws the copy away; the same one keeps it.
    const config = path.join(P.PRINTER_DIR, "config.json"), note = path.join(P.PRINTER_DIR, "standby-status.json");
    P.writeJson(config, { serverUrl: "ws://10.0.0.1:3000/agent", token: "t", serverId: copy.serverId });
    await real({ role: "printer", name: "Spare PC", server: "10.0.0.1:3000" });
    ok(fs.existsSync(file), "running Setup again for the same main computer keeps the copy");
    P.writeJson(note, { at: 1 });
    await real({ role: "printer", name: "Spare PC", server: "10.0.0.2:3000" });
    ok(!fs.existsSync(file) && !fs.existsSync(note), "pointing it at another main computer removes the copy");
    P.writeJson(file, copy);
    P.writeSettings({ role: "printer", name: "Spare PC", server: "" });

    // Left from when this computer was a main computer: it mustn't come back.
    P.writeJson(path.join(P.WEBSITE_DIR, "it-contact-setup.json"), { at: 1, contact: { phone: "+94000000000" } });
    // A copy sent by a still-running main computer just before the restart.
    const late = async () => { P.writeJson(file, copy); return { up: true, firewall: true }; };
    ok((await takeover.run(deps({ restart: late }))) === true && P.readSettings().role === "main" && !fs.existsSync(file), "Yes makes it the main computer and uses the copy up, even one that arrives late");
    ok(fs.readdirSync(P.WEBSITE_DIR).some((d) => d.startsWith("before-takeover-")), "what was there before is kept aside");
    ok((await takeover.run(deps())) === false && /already the main computer/.test(said.pop()), "a second press only says so");

    second = web(P.WEBSITE_DIR, PORT2);
    await up(PORT2);
    const about = (await call(PORT2, "GET", "/api/office-printing")).json;
    ok(about.id === copy.serverId && about.claimAt > copy.claimAt, "the new website has the same id and a later claim, whatever the clocks say");
    const again = computer(PORT2, old.token, { standby: false });
    open.push(again);
    ok(await again.has("welcome"), "the other computers' connections still work");
    const printers = (await call(PORT2, "GET", "/api/manage/printers")).json;
    ok(printers.some((p) => p.label === "Front desk laser") && (await call(PORT2, "GET", "/api/it-contact")).json.contact.phone === "+94771234567", "printer settings and the IT contact came along");

    // ---- the Check page's rows
    const rows = [];
    const check = require(ROOT + "/desktop/lib/check");
    check.standbyRows((good, title) => rows.push(good + " " + title), { from: "<Main>", at: Date.now() }, false, false);
    ok(/^false The main computer can't be reached/.test(rows[0]) && /^false After a takeover/.test(rows[1]), "the Check page says when to take over, and what wouldn't print");
  } finally {
    for (const c of open) c.ws.terminate();
    server.kill();
    if (second) second.kill();
  }
  console.log(n + " checks passed");
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
