// "Turn the paper over": seen and answered by the sender and at the printer's own computer only; the first answer
// counts; Continue prints the backs once, on the same printer, even if the sender's screen is long gone; Stop, failed
// front sides, a cleared queue and an hour of waiting print nothing; the printer's computer opens each box once.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), http = require("http"), { fork } = require("child_process");
const ROOT = path.join(__dirname, "..");
const NODE_PATH = [path.join(ROOT, "agent", "node_modules"), path.join(ROOT, "server", "node_modules"), process.env.NODE_PATH || ""].join(path.delimiter);
const PORT = 3729;
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(50); } return null; };

const home = fs.mkdtempSync(path.join(os.tmpdir(), "pbfl-"));
process.env.OP_DATA_DIR = path.join(home, "pc");
const WebSocket = require(path.join(ROOT, "agent", "node_modules", "ws"));
// This computer's own network address: a second "computer" to ask from.
const lan = Object.values(os.networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal && !i.address.startsWith("169.254"));
const LAN = lan && lan.address;

const server = fork(path.join(ROOT, "server", "server.js"), [], { silent: true, env: Object.assign({}, process.env, { NODE_PATH, PORT: String(PORT), PRINT_DATA_DIR: path.join(home, "web"), PRINT_UPLOAD_DIR: path.join(home, "web", "up"), NO_DISCOVERY: "1" }) });

// who: { cookie, host } - a browser, and the address it comes from.
function call(who, method, route, body) {
  return new Promise((resolve, reject) => {
    const raw = Buffer.isBuffer(body);
    const data = raw ? body : body ? Buffer.from(JSON.stringify(body)) : null;
    const headers = {};
    if (data) { headers["content-type"] = raw ? "application/pdf" : "application/json"; headers["content-length"] = data.length; }
    if (who.cookie) headers.cookie = who.cookie;
    const r = http.request({ host: who.host || "127.0.0.1", port: PORT, method, path: route, headers }, (res) => {
      if (!who.cookie && res.headers["set-cookie"]) who.cookie = res.headers["set-cookie"][0].split(";")[0];
      let t = ""; res.on("data", (d) => (t += d));
      res.on("end", () => { let json = null; try { json = JSON.parse(t); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json }); });
    });
    r.on("error", reject);
    r.end(data || undefined);
  });
}

// A printer computer: says hello, and reports each job as agent.js would when told to.
function computer(token, host, printer) {
  const c = { jobs: [] };
  const ws = (c.ws = new WebSocket("ws://" + host + ":" + PORT + "/agent"));
  ws.on("open", () => ws.send(JSON.stringify({ type: "hello", token, platform: "win32 10", printers: [{ name: printer, capabilities: null }] })));
  ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.type === "welcome") c.on = true; if (m.type === "job") c.jobs.push(m); });
  c.report = (status) => ws.send(JSON.stringify({ type: "status", jobId: c.jobs[c.jobs.length - 1].jobId, status }));
  return c;
}

(async () => {
  const open = [];
  try {
    const admin = {};
    await waitFor(() => call(admin, "GET", "/api/office-printing").catch(() => null), 15000);
    const add = async (name) => (await call(admin, "POST", "/api/manage/computers", { name })).json;
    // "Desk" is another computer (it connects over the network); "Front" is the main computer's own (127.0.0.1).
    const front = computer((await add("Front")).token, "127.0.0.1", "Front printer");
    open.push(front);
    await waitFor(() => front.on);
    let desk = null;
    if (LAN) {
      desk = computer((await add("Desk")).token, LAN, "Desk printer");
      open.push(desk);
      await waitFor(() => desk.on);
    }
    const printers = (await call(admin, "GET", "/api/manage/printers")).json;
    const idOf = (name) => printers.find((p) => p.name === name).id;

    const sender = {}; // a browser
    const send = async (printer, more, who = sender) => {
      const up = (await call(who, "POST", "/api/uploads/printout?name=Note.pdf", Buffer.from("%PDF-1.4 test %%EOF"))).json.upload;
      const res = await call(who, "POST", "/api/print", Object.assign({ uploadId: up.id, printerId: idOf(printer), options: { pageRanges: "1,3,5" }, backPages: "4,2", tryOtherPrinter: "other", label: "Amara" }, more));
      return { up, res };
    };
    const state = async (id, who = sender) => (await call(who, "GET", "/api/flips/" + id)).json.state;
    const frontsDone = async (pc, id) => { const had = pc.jobs.length; await waitFor(() => pc.jobs.length >= had); pc.report("done"); await waitFor(async () => (await state(id)) === "turn"); };
    const answer = (id, yes, who) => call(who, "POST", "/api/flips/" + id + "/answer", { yes });

    ok((await send("Front printer", { backPages: "2; rm" })).res.status === 400, "back pages that aren't page numbers are refused");

    // ---- at the printer's computer, over the network
    if (desk) {
      const atDesk = { host: LAN }, elsewhere = {}; // elsewhere: 127.0.0.1, not the Desk computer
      const { up, res } = await send("Desk printer", {});
      const id = res.json.flipId;
      await waitFor(() => desk.jobs.length === 1);
      ok(id && desk.jobs[0].options.pageRanges === "1,3,5", "the front sides go to the printer");
      ok((await state(id)) === "printing" && (await call(atDesk, "GET", "/api/flips")).json.length === 0, "nothing to answer while they print");
      await frontsDone(desk, id);
      const seen = (await call(atDesk, "GET", "/api/flips")).json;
      ok(seen.length === 1 && seen[0].here && !seen[0].mine && !seen[0].senderHere && seen[0].label === "Amara" && seen[0].backs === 2, "the printer's computer is asked");
      ok((await call(elsewhere, "GET", "/api/flips")).json.length === 0 && (await call(elsewhere, "GET", "/api/flips/" + id)).status === 404 &&
        (await answer(id, true, elsewhere)).status === 404, "another computer sees nothing and can't answer");
      // The sender's screen is closed: it throws its upload away.
      await call(sender, "DELETE", "/api/uploads/" + up.id);
      ok((await answer(id, true, atDesk)).json.state === "continued", "Continue at the printer");
      await waitFor(() => desk.jobs.length === 2);
      ok(desk.jobs[1].options.pageRanges === "4,2" && desk.jobs[1].printer === "Desk printer", "the back sides print on the same printer");
      await answer(id, true, sender);
      await answer(id, false, sender);
      await sleep(300);
      ok(desk.jobs.length === 2 && (await state(id)) === "continued", "the first answer counts: the backs print once");
      desk.report("done");

      // sent from the printer's own computer
      const there = { host: LAN };
      const own = (await send("Desk printer", {}, there)).res.json.flipId;
      await waitFor(() => desk.jobs.length === 3);
      desk.report("done");
      const mine = await waitFor(async () => (await call(there, "GET", "/api/flips")).json.find((f) => f.id === own));
      const watch = async () => (await call({ host: LAN }, "GET", "/api/flips")).json.find((f) => f.id === own); // the program there
      ok(mine.mine && (await watch()).senderHere, "sent from the printer's computer with that screen open: no second box");
      await answer(own, false, there);
    } else {
      console.log("  (no network card: the other-computer checks are skipped)");
    }

    // ---- the main computer's own printer, answered by the sender
    let id = (await send("Front printer", {})).res.json.flipId;
    await waitFor(() => front.jobs.length >= 1);
    await frontsDone(front, id);
    const local = (await call({}, "GET", "/api/flips")).json.find((f) => f.id === id);
    ok(local && local.here, "the main computer's own printer is answered from the main computer");
    if (LAN) ok((await call({ host: LAN }, "GET", "/api/flips")).json.some((f) => f.id === id), "...by its network address too");
    let count = front.jobs.length;
    ok((await answer(id, false, sender)).json.state === "stopped", "Stop here");
    await sleep(300);
    ok(front.jobs.length === count, "...prints nothing more");

    // ---- front sides that fail
    id = (await send("Front printer", {})).res.json.flipId;
    await waitFor(() => front.jobs.length === count + 1);
    front.report("failed");
    ok(await waitFor(async () => (await state(id)) === "failed"), "front sides that don't print leave nothing to turn over");

    // ---- a cleared queue
    id = (await send("Front printer", {})).res.json.flipId;
    await waitFor(() => front.jobs.length === count + 2);
    await frontsDone(front, id);
    await call(admin, "POST", "/api/manage/printers/" + encodeURIComponent(idOf("Front printer")) + "/clear-queue");
    ok((await state(id)) === "stopped", "clearing the printer's queue stops the back sides");

    // ---- marked out of order meanwhile
    id = (await send("Front printer", {})).res.json.flipId;
    await waitFor(() => front.jobs.length === count + 3);
    await frontsDone(front, id);
    await call(admin, "POST", "/api/manage/printers/" + encodeURIComponent(idOf("Front printer")) + "/broken", { broken: true });
    const no = await answer(id, true, sender);
    ok(no.status === 409 && /out of order/.test(no.json.error) && (await state(id)) === "turn", "an out-of-order printer says so and keeps waiting");
    await call(admin, "POST", "/api/manage/printers/" + encodeURIComponent(idOf("Front printer")) + "/broken", { broken: false });
    ok((await answer(id, true, sender)).json.state === "continued", "...and prints once it works again");

    // ---- an old page still sends the backs itself
    const old = await send("Front printer", { backPages: undefined, keepHeld: true });
    ok(old.res.status === 200 && !old.res.json.flipId && (await call(sender, "GET", "/api/uploads/" + old.up.id)).status === 200, "a page loaded before the update works as before");
  } finally {
    for (const c of open) c.ws.terminate();
    server.kill();
  }

  // ---- an hour of waiting (the module on its own)
  process.env.PRINT_DATA_DIR = path.join(home, "unit");
  process.env.PRINT_UPLOAD_DIR = path.join(home, "unit", "up");
  fs.mkdirSync(process.env.PRINT_UPLOAD_DIR, { recursive: true });
  const flips = require(ROOT + "/server/lib/flips");
  const copy = path.join(process.env.PRINT_UPLOAD_DIR, "back.pdf");
  fs.writeFileSync(copy, "%PDF-");
  const job = { id: "job_x", fileName: "a.pdf", label: "A", deviceId: "d", printerId: "p", printerName: "P", agentId: "a", options: {} };
  require(ROOT + "/server/lib/store").db.jobs.push(Object.assign({ status: "done" }, job));
  const f = flips.add({ job, uploadId: "u", storedPath: copy, backPages: "2", ip: "10.0.0.9" });
  const me = { deviceId: "d", ip: "10.0.0.9" };
  ok(flips.waiting(me).length === 1, "waiting");
  flips.expire(Date.now() + 61 * 60 * 1000);
  ok(flips.view(f, me).state === "expired" && flips.waiting(me).length === 0 && (await waitFor(() => !fs.existsSync(copy))), "after an hour it is dropped and its file removed");
  const now = Date.now;
  Date.now = () => now() + 20 * 1000;
  const later = flips.view(f, { deviceId: "other", ip: "10.0.0.9" }).senderHere;
  Date.now = now;
  ok(later === false, "a sender's screen that has gone quiet no longer counts as open");
  flips.expire(Date.now() + 121 * 60 * 1000);
  ok(!flips.find(f.id, me), "...and later forgotten");

  const held = require(ROOT + "/server/lib/held");
  const heldPdf = path.join(process.env.PRINT_UPLOAD_DIR, "held-discard.pdf");
  const backsStopPdf = path.join(process.env.PRINT_UPLOAD_DIR, "backs-stop.pdf");
  fs.writeFileSync(heldPdf, "%PDF-");
  fs.writeFileSync(backsStopPdf, "%PDF-");
  const hStop = held.create({ storedPath: heldPdf, originalName: "stop.pdf", size: 5 });
  const fStop = flips.add({ job: Object.assign({}, job, { id: "job_stop" }), uploadId: hStop.id, storedPath: backsStopPdf, backPages: "2", ip: "10.0.0.9", discardHeld: true });
  flips.answer(fStop, false);
  ok(!held.get(hStop.id) && (await waitFor(() => !fs.existsSync(heldPdf) && !fs.existsSync(backsStopPdf))), "pressing Stop here discards both the backs copy and the held file");

  const heldExpPdf = path.join(process.env.PRINT_UPLOAD_DIR, "held-exp.pdf");
  const backsExpPdf = path.join(process.env.PRINT_UPLOAD_DIR, "backs-exp.pdf");
  fs.writeFileSync(heldExpPdf, "%PDF-");
  fs.writeFileSync(backsExpPdf, "%PDF-");
  const hExp = held.create({ storedPath: heldExpPdf, originalName: "exp.pdf", size: 5 });
  flips.add({ job: Object.assign({}, job, { id: "job_exp" }), uploadId: hExp.id, storedPath: backsExpPdf, backPages: "2", ip: "10.0.0.9", discardHeld: true });
  flips.expire(Date.now() + 61 * 60 * 1000);
  ok(!held.get(hExp.id) && (await waitFor(() => !fs.existsSync(heldExpPdf) && !fs.existsSync(backsExpPdf))), "expiring after an hour discards both the backs copy and the held file");

  // ---- the program on the printer's computer
  const { watcher } = require(ROOT + "/desktop/lib/flipwatch");
  require(ROOT + "/desktop/lib/paths").writeSettings({ role: "printer", name: "Desk", server: "" });
  const opened = [];
  const list = [{ id: "flip_aa", here: true }, { id: "flip_bb", here: true, senderHere: true }, { id: "flip_cc", here: false }, { id: "x&calc", here: true }];
  const check = watcher({ findWebsite: async () => "http://main:3000", get: async () => ({ status: 200, json: list }), open: (url) => opened.push(url) });
  await check();
  await check();
  ok(opened.join() === "http://main:3000/?flip=flip_aa", "opens each box once; not its own sender's, another computer's, or anything odd");
  require(ROOT + "/desktop/lib/paths").writeSettings({ role: "client", name: "Desk", server: "" });
  list.push({ id: "flip_dd", here: true });
  await check();
  ok(opened.length === 1, "a computer with no printer of its own doesn't ask");

  console.log(n + " checks passed");
  process.exit(0);
})().catch((err) => { console.error(err); server.kill(); process.exit(1); });
