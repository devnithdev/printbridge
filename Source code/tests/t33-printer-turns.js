// Run the agent's job handlers without starting the network or sending a file to a printer.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "../agent", file), "utf8");
const agent = read("agent.js"), print = read("lib/print.js");
function section(source, start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert(a >= 0 && b > a, "Could not find " + start);
  return source.slice(a, b);
}

let n = 0;
function ok(value, message) {
  assert(value, message);
  console.log("  ok -", message);
  n++;
}

const printed = [], statuses = new Map(), busy = new Set();
let now = 1000, wake, release;
const holdFirst = new Promise(resolve => { release = resolve; });
const tick = () => new Promise(resolve => setImmediate(resolve));

// Use the same queue check and Clear queue message as the installed agent.
// A fake clock lets us reach the deadline without making CI wait half an hour.
const { handleJob, clear } = vm.runInNewContext([
  section(print, "async function jobsInQueue(", "// --- the one function"),
  section(agent, "let printingNow =", "// --- managed mode"),
  "function clear(message) {",
  section(agent, 'if (message.type === "clear-queue"', '\n  });'),
  "}",
  "({ handleJob, clear })",
].join("\n"), {
  Date: { now: () => now }, STALE_MINUTES: 30, IS_WINDOWS: false,
  setTimeout: resolve => { wake = resolve; },
  run: async (command, args) => {
    assert.equal(command, "lpstat");
    return { ok: true, stdout: busy.has(args[1]) ? "busy\n" : "" };
  },
  config: { dryRun: false }, RUN_ID: "test", handledJobs: new Map(),
  lastState: "", lastMessage: "", writeStatus() {}, rememberJob() {},
  jobKey: job => job.jobId, downloadFile: async (url, id) => id,
  fs: { unlink: (file, done) => done() },
  knownPrinter: name => name === "A", checkHealth() {},
  clearPrinterQueue: async name => busy.delete(name),
  reportStatus: (id, status, message, nativeId, noFailover) => statuses.set(id, { status, message, noFailover }),
  printFile: async (printer, id) => {
    printed.push(id);
    if (id === "first") await holdFirst;
    return { detail: "printed" };
  },
});
const send = (jobId, printer = "A") => handleJob({ jobId, printer });

async function test() {
  const first = send("first"), second = send("second"), other = send("other", "B");
  await tick();
  ok(printed.join() === "first,other", "the second printout waits on A while B can print");
  ok(statuses.get("other").status === "done" && statuses.get("first").status === "printing",
    "another printer can finish before the first does");
  release();
  await Promise.all([first, second, other]);
  ok(printed.join() === "first,other,second", "the same printer prints in arrival order");

  busy.add("A");
  const stuck = send("stuck");
  await tick();
  ok(typeof wake === "function" && !printed.includes("stuck"), "a busy printer holds the job");
  now += 29 * 60000;
  const later = send("later");
  now += 60000;
  wake();
  await tick();
  const failure = statuses.get("stuck");
  ok(failure.status === "failed" && failure.message.includes("busy or stuck") && !printed.includes("stuck"),
    "the first job times out with a reason");
  busy.delete("A");
  wake();
  await Promise.all([stuck, later]);
  ok(statuses.get("later").status === "done", "the next job gets its own remaining time");

  busy.add("A");
  const waiting = [send("waiting"), send("queued")];
  await tick();
  now++;
  clear({ type: "clear-queue", printer: "A" });
  wake();
  await Promise.all(waiting);
  for (const id of ["waiting", "queued"]) {
    const result = statuses.get(id);
    ok(result.status === "failed" && result.noFailover && result.message.includes("queue was cleared") &&
      !printed.includes(id), id + " is cancelled without printing elsewhere");
  }
  now++;
  await send("fresh");
  ok(statuses.get("fresh").status === "done", "a new job can print after clearing");
  console.log(n + " checks passed");
}

// An unresolved promise by itself would let Node exit successfully.
const timeout = setTimeout(() => { throw new Error("Printer turns did not finish"); }, 5000);
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(timeout));
