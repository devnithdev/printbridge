// Weak Wi-Fi and full queues: a dropped connection must not lose a printout or leave the
// page stuck, and leftovers must not block new printouts.
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), http = require("http"), crypto = require("crypto"), assert = require("assert");
const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
const section = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); assert(a >= 0 && b > a, "Could not find " + from); return s.slice(a, b); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pb36-"));
let n = 0, bad = 0;
const ok = (c, m) => { if (c) { n++; console.log("  ok -", m); } else { bad++; console.log("  FAILED -", m); } };

// --- a printout from Word or Excel, with a clock moved by hand
async function printout(backAfter, { answer, arrivedAgo = 0 } = {}) {
  let now = 1e6, posts = 0, opened = 0, problem = null, fullSearches = 0;
  const send = vm.runInNewContext(section(read("desktop/lib/outbox.js"), "// How long a printout", "// Windows file names can't") + "; send", {
    Date: { now: () => now }, Promise, encodeURIComponent, path, B: { NAME: "PrintBridge" },
    wait: async (ms) => { now += ms; }, looksComplete: () => true, timeLabel: () => "",
    fs: { readFileSync: () => Buffer.from("%PDF"), mkdirSync() {}, renameSync() {} }, UNSENT_DIR: () => dir, safeFileName: (t) => t,
    findWebsite: async (search, o) => { if (search && !(o && o.tcp === false)) fullSearches++; now += 1500; return now - 1e6 >= backAfter ? "http://main" : null; },
    request: async () => { posts++; return answer || { status: 200, json: { openUrl: "/?upload=1" } }; },
    openInBrowser: () => { opened++; }, discard() {}, showProblem: (name, kept) => { problem = kept || "-"; },
  });
  await send({ file: "x", name: Promise.resolve("Budget"), at: now - arrivedAgo }, { line() {} });
  return { posts, opened, problem, took: now - 1e6, fullSearches };
}

// --- a printer's computer fetching the file
async function download(answers) {
  let asked = 0;
  const server = http.createServer((req, res) => {
    const a = answers[Math.min(asked++, answers.length - 1)];
    if (a === "cut") { res.writeHead(200, { "Content-Length": 1000 }); res.write("x".repeat(100)); setTimeout(() => res.destroy(), 20); return; }
    if (typeof a === "number") { res.writeHead(a); res.end(); return; }
    res.end(a);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const downloadFile = vm.runInNewContext(section(read("agent/agent.js"), "// Downloads the file with Node's", "// Jobs this computer has already taken") + "; downloadFile", {
    HTTP_BASE: "http://127.0.0.1:" + server.address().port, config: { token: "t" }, DOWNLOAD_DIR: dir, http, https: http, fs, path, Buffer, Error, Promise,
    console: { log() {} }, sleep: async () => {},
  });
  const out = await downloadFile("/f", "job" + asked).then((f) => fs.readFileSync(f, "utf8"), (e) => "failed: " + e.message);
  server.close();
  return { out, asked };
}

// --- the print window
async function pressPrint(fetchAnswer, files) {
  const els = {}, $ = (id) => els[id] || (els[id] = {});
  const page = read("server/public/app.js"), calls = [];
  const take = (name) => { const m = page.match(new RegExp("\n((?:async )?function " + name + "\\([^)]*\\) \\{[\\s\\S]*?\n\\})")); assert(m, "app.js has no " + name); return m[1]; };
  const entries = files.map((name, key) => ({ name, key, chosen: new Set(), uploadId: "u" + key }));
  const w = vm.runInNewContext(`let sending = false, pendingFiles = [], pageMessageTimer; const HAND_FLIP = "hand";
    ${/function timeLimit\(/.test(page) ? take("timeLimit") : ""}
    ${["api", "dispatchPrintJobs", "sendPrints"].map(take).join("\n")}
    ({ sendPrints, sending: () => sending })`, {
    $, Promise, Map, Set, Object, JSON, Error, AbortController, setPageMessage: (t) => { els.page = t; },
    setTimeout: (f) => setTimeout(f, 30), clearTimeout, // 90 seconds pass quickly here
    fetch: (url, o) => { calls.push(url); return fetchAnswer(o && o.signal); },
    rememberPrinter() {}, myName: () => "Dev", defaultEntryOptions: () => ({}), rangesText: () => "", updatePrintButton() {}, loadBucket() {}, renderPrintModal() {},
    refreshPrintersNow() {}, closePrintModal: () => { els.closed = true; }, loadQueue: async () => {},
  });
  const done = w.sendPrints({ jobs: entries.map((entry) => ({ entry, printer: { id: "p", name: "Canon" }, last: true })) });
  const finished = await Promise.race([done.then(() => true), new Promise((r) => setTimeout(() => r(false), 1500))]);
  return { finished, sending: w.sending(), text: $("printMessage").textContent || "", calls: calls.length, closed: !!els.closed };
}
const silence = (signal) => new Promise((resolve, reject) => { if (signal) signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }))); });

(async () => {
  let r = await printout(40000);
  ok(r.posts === 1 && r.opened === 1 && !r.problem, "a printout from Excel waits out 40 seconds without Wi-Fi, and arrives once");
  r = await printout(Infinity);
  ok(!r.posts && r.problem && r.problem !== "-" && r.took >= 115000 && r.took < 150000, "with no website for about 2 minutes: kept, and it says so");
  ok(r.fullSearches <= 2, "...without searching the whole network over and over");
  r = await printout(Infinity, { arrivedAgo: 200000 });
  ok(r.problem && r.took < 30000, "one that already waited behind another isn't made to wait 2 minutes more");
  r = await printout(0, { answer: { status: 413, json: {} } });
  ok(r.posts === 1 && r.problem, "a clear no from the website isn't asked again");
  r = await printout(0, { answer: { status: 500, json: {} } });
  ok(r.posts === 3 && r.problem, "a website with a problem of its own is asked 3 times, not for 2 minutes");

  r = await download(["cut", "the file"]);
  ok(r.out === "the file" && r.asked === 2, "a download cut off part-way is fetched again, whole");
  r = await download([404]);
  ok(r.asked === 1 && /status 404/.test(r.out), "a file that is gone isn't asked for again");
  r = await download(["cut"]);
  ok(r.asked === 3 && /^failed/.test(r.out), "it gives up after 3 tries");

  r = await pressPrint(silence, ["a", "b", "c"]);
  ok(r.finished && !r.sending, "no answer to Print: the window is freed again");
  ok(/check the queue/i.test(r.text) && r.calls === 1, "...it says to check the queue first, and the other files aren't tried one by one");
  r = await pressPrint(async () => { throw new TypeError("Failed to fetch"); }, ["a"]);
  ok(/check the queue/i.test(r.text), "a connection lost while sending says the same");
  r = await pressPrint(async () => ({ ok: true, text: async () => "{}" }), ["a", "b"]);
  ok(r.closed && r.calls === 2, "with a working connection every file is sent");
  r = await pressPrint(async () => ({ ok: false, text: async () => '{"error":"That printer is off."}' }), ["a", "b"]);
  ok(r.calls === 2 && /printer is off/.test(r.text), "an answer that says no is shown as it is, and the next file is still tried");

  // --- the drop page: leftovers in its list
  const src = read("relay/worker.js").replace("__PAGE__", '""').replace("__APP__", '""');
  const worker = (await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"))).default;
  const token = "x".repeat(40), kv = new Map([["office", JSON.stringify({ hash: crypto.createHash("sha256").update(token).digest("hex") })]]);
  const PB = {
    get: async (k, type) => { const v = kv.get(k); return v === undefined ? null : type === "json" ? JSON.parse(v) : v; }, put: async (k, v) => { kv.set(k, v); }, delete: async (k) => { kv.delete(k); },
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
  };
  const real = "f".repeat(24);
  kv.set("queue", JSON.stringify(Array.from({ length: 60 }, (_, i) => i.toString(16).padStart(24, "a")).concat(real)));
  kv.set("job:" + real, JSON.stringify({ id: real }));
  const look = async (q) => (await (await worker.fetch(new Request("https://x/office/queue" + q, { headers: { Authorization: "Bearer " + token } }), { PB })).json()).jobs.map((j) => j.id);
  ok((await look("?full=1")).join() === real, "drop page: 60 leftovers don't hide a new file from the full look");
  await look("?full=1");
  ok(kv.get("queue") === JSON.stringify([real]), "...and they are cleared away, the new file kept");
  ok((await look("")).join() === real, "...so the ordinary look finds it again");

  // --- the Mac's sleep times
  const calls = [], files = {};
  let custom = "Battery Power:\n sleep 5\n disksleep 10\nAC Power:\n sleep 15\n disksleep 20\n";
  const mac = { exports: {} };
  vm.runInNewContext(read("desktop/lib/power.mac.js"), {
    module: mac, console: { log() {} }, Object, String, JSON,
    require: (m) => m === "fs" ? { existsSync: (f) => f in files, writeFileSync: (f, t) => { files[f] = t; }, rmSync() {} } : m === "path" ? path
      : m === "./paths" ? { DATA_DIR: dir, ensureDirs() {}, readJson: (f) => (f in files ? JSON.parse(files[f]) : null) }
        : m === "./win" ? { run: async (cmd, args) => { calls.push(args.join(" ")); return { ok: true, stdout: args.join(" ") === "-g custom" ? custom : "", stderr: "" }; } } : { NAME: "PrintBridge" },
  });
  const normal = custom; custom = "";
  await mac.exports.save();
  ok(!Object.keys(files).length, "Mac: sleep times that couldn't be read aren't noted as \"none\"");
  custom = normal;
  await mac.exports.save();
  await mac.exports.apply({ keepAwake: true });
  calls.length = 0;
  await mac.exports.apply({ keepAwake: false, lidAction: "sleep" });
  ok(calls.includes("-c sleep 15") && calls.includes("-b sleep 5") && calls.includes("-c disksleep 20"), "Mac: unticking \"Keep this computer awake\" puts the earlier sleep times back");

  // --- 70 files at once
  const held = require(ROOT + "/server/lib/held");
  let handler; const gone = [], codes = [];
  vm.runInNewContext(section(read("server/server.js"), 'app.post("/api/uploads",', "// A printout from the"), {
    app: { post: (p, m, h) => { handler = h; } }, upload: { single() {} }, handleAsync: (h) => h, held, publicUpload: (e) => e,
    fs: { unlink: (f, done) => { gone.push(f); done(); }, statSync: () => ({ size: 1 }) },
    readyToPrint: async (f) => { await new Promise((r) => setTimeout(r, 20)); return f.path + ".pdf"; },
  });
  await Promise.all(Array.from({ length: 70 }, (_, i) => {
    let code = 200;
    const res = { status: (c) => { code = c; return res; }, json: () => { codes.push(code); } };
    return handler({ file: { path: "f" + i, originalname: "a.docx", size: 1 } }, res);
  }));
  ok(held.count() === 60 && codes.filter((c) => c === 429).length === 10 && gone.length === 10 && gone.every((f) => /\.pdf$/.test(f)), "70 files at once: 60 are kept, 10 refused and deleted");

  // --- a nearly full disk
  const durable = require(ROOT + "/agent/lib/durable");
  const file = path.join(dir, "s.json"), realWrite = fs.writeSync, text = "x".repeat(200);
  fs.writeSync = (fd, data, ...rest) => (typeof data === "string" ? realWrite(fd, data.slice(0, 50)) : realWrite(fd, data, ...rest)); // the disk takes only part
  durable.writeJson(file, { text });
  fs.writeSync = realWrite;
  ok((durable.readJson(file) || {}).text === text, "settings are written whole, even when the disk takes them in pieces");

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(n + " checks passed" + (bad ? ", " + bad + " FAILED" : ""));
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
