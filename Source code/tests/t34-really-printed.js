// "Printed" means it left the printer's queue, not only that Windows or macOS took it;
// and a dropped connection must not lose the printouts waiting their turn.
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), assert = require("assert"), { EventEmitter } = require("events");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pbr-"));
process.env.PRINT_DATA_DIR = dir;
process.env.PRINT_UPLOAD_DIR = path.join(dir, "u");
fs.mkdirSync(process.env.PRINT_UPLOAD_DIR);
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };

const ROOT = path.join(__dirname, "..");
const { db } = require(ROOT + "/server/lib/store");
const agents = require(ROOT + "/server/lib/agents");
const jobs = require(ROOT + "/server/lib/jobs");
const { hashToken } = require(ROOT + "/server/lib/ids");
const read = (f) => fs.readFileSync(path.join(ROOT, "agent", f), "utf8").replace(/\r\n/g, "\n");
const section = (s, from, to) => { const a = s.indexOf(from), b = s.indexOf(to, a); assert(a >= 0 && b > a, "Could not find " + from); return s.slice(a, b); };
const tick = () => new Promise((r) => setTimeout(r, 5));

// The printer computer's own code, with a stand-in Mac queue and a clock that is moved by hand.
let now = Date.now(), reports = () => {};
const queue = new Set(), printed = [], sleepers = [], remembered = new Map();
const wake = async (ms) => { now += ms; sleepers.splice(0).forEach((r) => r()); await tick(); };
const agent = vm.runInNewContext([
  section(read("lib/print.js"), "async function jobsInQueue(", "// --- the one function"),
  section(read("agent.js"), "let printingNow =", "// --- managed mode"),
  "({ handleJob, clearedAt })",
].join("\n"), {
  Date: { now: () => now }, STALE_MINUTES: 30, IS_WINDOWS: false, console: { log() {} }, process, path,
  describe: require(ROOT + "/agent/lib/health").describe,
  setTimeout: (r) => { sleepers.push(r); },
  run: async (cmd, args) => ({ ok: true, stdout: args[0] === "-o" ? [...queue].map((id) => id + " me 1024 now\n").join("") : "printer P is idle.\n" }),
  config: { dryRun: false }, RUN_ID: "x", handledJobs: remembered, lastState: "", lastMessage: "", writeStatus() {},
  rememberJob: (k, v) => remembered.set(k, v), forgetJob: (k) => remembered.delete(k),
  jobKey: (j) => j.jobId, fs: { unlink: (f, done) => done() },
  downloadFile: async (url, id) => {
    const [, , , jobId, token] = url.split("/");
    if (!jobs.fileForToken(jobId, token)) throw new Error("Download failed with status 404");
    return id;
  },
  printFile: async (p, id) => { printed.push(id); queue.add("P-" + id); return { nativeJobId: "P-" + id, detail: "ok" }; },
  reportStatus: (jobId, status, message, nativeId, noFailover) => reports({ type: "status", jobId, status, message, noFailover }),
});

// Its connection to the main computer.
function connect() {
  const s = new EventEmitter();
  s.readyState = 1; s.OPEN = 1; s.close = () => {};
  s.send = (t) => { const m = JSON.parse(t); if (m.type === "job") agent.handleJob(m); };
  reports = (m) => s.emit("message", JSON.stringify(m));
  agents.handleConnection(s, { socket: { remoteAddress: "192.168.1.9" } });
  s.emit("message", JSON.stringify({ type: "hello", token: "tok", agentName: "Desk", printers: [{ name: "P" }] }));
  return s;
}
let made = 0;
function send(allowFailover) {
  const file = path.join(dir, "u", ++made + ".pdf");
  fs.writeFileSync(file, "%PDF");
  const job = jobs.createJob({ deviceId: "d", label: "x", file: { originalName: "a.pdf", storedPath: file }, printer: db.printers[0], options: {}, allowFailover });
  jobs.dispatch(job);
  return job;
}

(async () => {
  db.agents.push({ id: "a1", name: "Desk", tokenHash: hashToken("tok") });
  connect();

  const a = send(), b = send();
  await tick();
  ok(printed.join() === a.id && a.status === "printing", "handed to the printer's queue, it isn't called printed yet");
  connect(); // the network dropped and came back; both are sent again
  await tick();
  queue.clear(); // it came out
  await wake(3000);
  ok(a.status === "done", "it is printed once it has left the queue");
  await wake(3000);
  ok(printed.join() === a.id + "," + b.id && b.status === "printing", "one that waited its turn through a dropped connection still prints");
  queue.clear();
  await wake(3000); await wake(3000);
  ok(b.status === "done" && printed.length === 2, "...and each comes out once");

  const c = send(true);
  await tick();
  await wake(28 * 60000);
  ok(c.status === "printing", "it is given time while the printer is stuck");
  await wake(2 * 60000);
  ok(c.status === "failed" && /didn't print this in 30 minutes/.test(c.statusMessage) && printed.length === 3, "a printer that never prints it: failed, with the reason, and not sent to another printer");
  queue.clear();

  const d = send();
  await tick();
  now++; agent.clearedAt.set("P", now); queue.clear();
  await wake(3000);
  ok(d.status === "failed" && /queue was cleared/.test(d.statusMessage), "cleared at the office while waiting: not called printed");

  const link = /files\/[^/]+\/(.+)$/;
  let url = ""; const s = connect(); s.send = (t) => { url = JSON.parse(t).fileUrl || url; };
  const e = send(); const token = url.match(link)[1];
  ok(!!jobs.fileForToken(e.id, token) && !jobs.fileForToken(e.id, "x" + token), "a link works, a wrong one doesn't");
  jobs.finish(e, "cancelled", "");
  ok(!jobs.fileForToken(e.id, token), "no link works once the job is over");

  // One failed look at the queue isn't an answer; three are.
  const { waitUntilPrinted } = require(ROOT + "/agent/lib/print");
  const looks = (list) => waitUntilPrinted("P", "j.pdf", "P-1", 1000, 1, async () => list.shift());
  ok(await looks([null, "waiting", null, null, "gone"]) === "printed" && await looks([null, null, null]) === "unknown", "a queue that can't be read for a moment is looked at again");

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(n + " checks passed");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
