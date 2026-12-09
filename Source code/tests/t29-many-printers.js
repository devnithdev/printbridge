// Any file on any printer: the plan of prints (one per file and printer, the last of a file takes the held file), what
// the chosen printers can all do, the wording of the 7-second screen, and the website keeping a file for each printer
// it still has to go to - also while it waits for the paper to be turned.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), http = require("http"), vm = require("vm"), { fork } = require("child_process");
const ROOT = path.join(__dirname, "..");
const NODE_PATH = [path.join(ROOT, "agent", "node_modules"), path.join(ROOT, "server", "node_modules"), process.env.NODE_PATH || ""].join(path.delimiter);
const PORT = 3731;
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(50); } return null; };

// ---- the page's own helpers, taken straight from its code
const page = fs.readFileSync(path.join(ROOT, "server", "public", "app.js"), "utf8");
const take = (name) => page.match(new RegExp("(?:async )?function " + name + "\\([^)]*\\) \\{[\\s\\S]*?\\r?\\n\\}"))[0];
const helpers = vm.runInNewContext(["printPlan", "describePlan", "commonAbilities", "dispatchPrintJobs"].map(take).join("\n") + "; ({ printPlan, describePlan, commonAbilities, dispatchPrintJobs })");
const X = { id: "x", name: "X", label: "Front laser" }, Y = { id: "y", name: "Y" }, Z = { id: "z", name: "Z" };
const a = { name: "a.pdf" }, b = { name: "b.pdf" }, c = { name: "c.pdf" };
const goes = new Map([[a, [X]], [b, [X, Y]], [c, [Y, X, Z]]]);
const plan = helpers.printPlan([a, b, c], (e) => goes.get(e));
ok(plan.map((j) => j.entry.name[0] + j.printer.id + (j.last ? "!" : "")).join() === "ax!,bx,by!,cy,cx,cz!", "one print for each file and printer, each file's last one marked");
ok(helpers.printPlan([a], () => []).length === 0, "a file with no printer makes no print");
ok(helpers.describePlan(plan) === "3 files on 3 printers (6 prints).", "the 7-second screen says what is going where");
ok(helpers.describePlan([{ entry: a, printer: X }]) === "a.pdf on Front laser." && helpers.describePlan([{ entry: a, printer: X }, { entry: b, printer: X }]) === "2 files on Front laser.", "...and keeps today's words for one printer");

const big = { capabilities: { color: true, duplex: true, paperSizes: ["A4", "A5"], maxCopies: 50 } };
const old = { capabilities: { color: false, duplex: false, duplexByHand: true, paperSizes: ["A4"], pageRanges: false } };
let can = helpers.commonAbilities([big]);
ok(can.sides === "two" && can.papers.join() === "A4,A5" && can.color && can.maxCopies === 50 && can.notes.length === 0, "one printer: everything it can do, no notes");
can = helpers.commonAbilities([big, old]);
ok(can.sides === "" && can.papers.join() === "A4" && can.color && can.maxCopies === 50 && can.noRanges && can.notes.length === 3, "two printers: only what both can do, and the page says what was left out");
ok(helpers.commonAbilities([old, { capabilities: { duplexByHand: true } }]).sides === "hand", "both sides by hand when every printer needs it");
ok(helpers.commonAbilities([{ capabilities: null }, big]).sides === "", "a printer that doesn't say what it can do is not assumed to do more");

// ---- the website
const home = fs.mkdtempSync(path.join(os.tmpdir(), "pbmp-"));
const server = fork(path.join(ROOT, "server", "server.js"), [], { silent: true, env: Object.assign({}, process.env, { NODE_PATH, PORT: String(PORT), PRINT_DATA_DIR: path.join(home, "web"), PRINT_UPLOAD_DIR: path.join(home, "web", "up"), NO_DISCOVERY: "1" }) });
const WebSocket = require(path.join(ROOT, "agent", "node_modules", "ws"));
function call(who, method, route, body) {
  return new Promise((resolve, reject) => {
    const raw = Buffer.isBuffer(body);
    const data = raw ? body : body ? Buffer.from(JSON.stringify(body)) : null;
    const headers = {};
    if (data) { headers["content-type"] = raw ? "application/pdf" : "application/json"; headers["content-length"] = data.length; }
    if (who.cookie) headers.cookie = who.cookie;
    const r = http.request({ host: "127.0.0.1", port: PORT, method, path: route, headers }, (res) => {
      if (!who.cookie && res.headers["set-cookie"]) who.cookie = res.headers["set-cookie"][0].split(";")[0];
      let t = ""; res.on("data", (d) => (t += d));
      res.on("end", () => { let json = null; try { json = JSON.parse(t); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json }); });
    });
    r.on("error", reject);
    r.end(data || undefined);
  });
}
function computer(token, printer) {
  const c = { jobs: [] };
  const ws = (c.ws = new WebSocket("ws://127.0.0.1:" + PORT + "/agent"));
  ws.on("open", () => ws.send(JSON.stringify({ type: "hello", token, platform: "win32 10", printers: [{ name: printer, capabilities: null }] })));
  ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.type === "welcome") c.on = true; if (m.type === "job") c.jobs.push(m); });
  c.report = (status) => ws.send(JSON.stringify({ type: "status", jobId: c.jobs[c.jobs.length - 1].jobId, status }));
  return c;
}

(async () => {
  const open = [];
  try {
    const admin = {}, sender = {};
    await waitFor(() => call(admin, "GET", "/api/office-printing").catch(() => null), 15000);
    const add = async (name) => (await call(admin, "POST", "/api/manage/computers", { name })).json;
    const cx = computer((await add("One")).token, "Printer X"), cy = computer((await add("Two")).token, "Printer Y");
    open.push(cx, cy);
    await waitFor(() => cx.on && cy.on);
    const list = (await call(admin, "GET", "/api/manage/printers")).json;
    const idOf = (name) => list.find((p) => p.name === name).id;
    const upload = async () => (await call(sender, "POST", "/api/uploads/printout?name=Note.pdf", Buffer.from("%PDF-1.4 test %%EOF"))).json.upload;
    const print = (up, printer, more) => call(sender, "POST", "/api/print", Object.assign({ uploadId: up.id, printerId: idOf(printer), options: {}, label: "Amara" }, more));
    const held = async (up) => (await call(sender, "GET", "/api/uploads/" + up.id)).status === 200;

    // ---- one file, two printers
    let up = await upload();
    ok((await print(up, "Printer X", { keepHeld: "true" })).status === 200 && await held(up), "the first printer's print leaves the file held for the next");
    ok((await print(up, "Printer Y")).status === 200 && !(await held(up)), "the last printer's print takes it");
    await waitFor(() => cx.jobs.length === 1 && cy.jobs.length === 1);
    ok(cx.jobs.length === 1 && cy.jobs.length === 1, "each printer got the file once");
    ok((await print(up, "Printer X")).status === 400, "a file already taken can't be printed again");

    // ---- one file, two printers, both sides by hand on each
    up = await upload();
    const front = (await print(up, "Printer X", { options: { pageRanges: "1,3" }, backPages: "4,2", keepHeld: "true" })).json;
    await waitFor(() => cx.jobs.length === 2);
    cx.report("done");
    await waitFor(async () => (await call(sender, "GET", "/api/flips/" + front.flipId)).json.state === "turn");
    ok((await call(sender, "POST", "/api/flips/" + front.flipId + "/answer", { yes: true })).json.state === "continued" && await held(up), "turning the paper at the first printer doesn't take the file the second one needs");
    const second = (await print(up, "Printer Y", { options: { pageRanges: "1,3" }, backPages: "4,2" })).json;
    ok(!!second.flipId && await held(up), "the second printer's print can still be made");
    await waitFor(() => cy.jobs.length === 2);
    cy.report("done");
    await waitFor(async () => (await call(sender, "GET", "/api/flips/" + second.flipId)).json.state === "turn");
    ok((await call(sender, "POST", "/api/flips/" + second.flipId + "/answer", { yes: true })).json.state === "continued" && !(await held(up)), "...and the file goes once the last one's paper is turned");
    await waitFor(() => cx.jobs.length === 3 && cy.jobs.length === 3);
    ok(cx.jobs[2].options.pageRanges === "4,2" && cy.jobs[2].options.pageRanges === "4,2", "each printer prints its own back sides");

    // ---- concurrent per-printer dispatch: different printers run in parallel,
    //      same printer waits in order, and same file waits only for keepHeld send
    let finishFlip;
    const flipWait = new Promise((r) => { finishFlip = r; });
    const events = [];
    const e1 = { key: 1 }, e2 = { key: 2 };
    const dispatched = helpers.dispatchPrintJobs([
      { entry: e1, printer: X, last: false, label: "x1" },
      { entry: e1, printer: Y, last: true, label: "y1" },
      { entry: e2, printer: X, last: true, label: "x2" },
    ], async (job, markSent) => {
      events.push("start:" + job.label);
      await sleep(10);
      markSent();
      if (job.label === "x1") await flipWait;
      events.push("end:" + job.label);
    });
    await sleep(60);
    ok(events.includes("start:x1") && events.includes("start:y1") && events.includes("end:y1"), "another printer prints straight away without waiting for a hand-flip on the first");
    ok(!events.includes("start:x2"), "a second job for the same printer waits until the hand-flip finishes");
    finishFlip();
    await dispatched;
    ok(events.indexOf("end:x1") < events.indexOf("start:x2") && events.includes("end:x2"), "second job on that printer runs right after the hand-flip completes");
  } finally {
    for (const c of open) c.ws.terminate();
    server.kill();
  }
  console.log(n + " checks passed");
  process.exit(0);
})().catch((err) => { console.error(err); server.kill(); process.exit(1); });
