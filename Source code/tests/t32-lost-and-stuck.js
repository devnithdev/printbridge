// Things that went missing or came out late: a job sent into a connection that
// had died, a stuck printout on a Mac after a restart, and an update that
// couldn't be undone because one step wouldn't start.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), { EventEmitter } = require("events");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pbl-"));
process.env.PRINT_DATA_DIR = dir;
process.env.PRINT_UPLOAD_DIR = path.join(dir, "u");
fs.mkdirSync(process.env.PRINT_UPLOAD_DIR);
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };

const ROOT = path.join(__dirname, "..");
const { db } = require(ROOT + "/server/lib/store");
const agents = require(ROOT + "/server/lib/agents");
const jobs = require(ROOT + "/server/lib/jobs");
const { hashToken } = require(ROOT + "/server/lib/ids");
const { macHealth } = require(ROOT + "/agent/lib/health");
const { run } = require(ROOT + "/desktop/lib/updater");

// A stand-in connection from a printer computer.
function connect(token) {
  const s = new EventEmitter();
  s.readyState = 1; s.OPEN = 1; s.got = [];
  s.send = (t) => s.got.push(JSON.parse(t));
  s.close = () => {}; // a dead connection: its "close" only comes much later
  s.jobs = () => s.got.filter((m) => m.type === "job").length;
  agents.handleConnection(s, { socket: { remoteAddress: "192.168.1.9" } });
  s.emit("message", JSON.stringify({ type: "hello", token, agentName: "Desk", printers: [{ name: "HP LaserJet" }] }));
  return s;
}

(async () => {
  db.agents.push({ id: "a1", name: "Desk", tokenHash: hashToken("tok") });
  const first = connect("tok");
  const file = path.join(dir, "u", "a.pdf");
  fs.writeFileSync(file, "%PDF");
  const job = jobs.createJob({ deviceId: "d", label: "x", file: { originalName: "a.pdf", storedPath: file }, printer: db.printers[0], options: {}, allowFailover: false });
  jobs.dispatch(job);
  ok(first.jobs() === 1 && job.status === "sent", "a job goes to the printer's computer");
  const second = connect("tok"); // the network dropped: the computer is back before the old connection was noticed dead
  ok(second.jobs() === 1, "a job sent into a connection that had died is sent again on the new one");
  first.emit("close");
  ok(agents.isOnline("a1") && second.jobs() === 1, "...and the old connection closing later changes nothing");
  second.emit("close");

  // A Mac's queue, asked just after PrintBridge started (nothing remembered).
  const at = (minutes) => { const d = new Date(Date.now() - minutes * 60000).toString().split(" "); return d.slice(0, 3).join(" ") + " " + d[4] + " " + d[3]; };
  const mac = async (state, lines) => {
    const cancelled = [];
    const list = await macHealth(async (cmd, args) => {
      if (cmd === "cancel") { cancelled.push(args[0]); return { ok: true, stdout: "" }; }
      return { ok: true, stdout: args[0] === "-p" ? state : lines.join("\n") + "\n" };
    });
    return { cancelled: cancelled.join(), p: list[0] };
  };
  const line = (id, when) => id + "              dev            1024   " + when;
  let r = await mac("printer HP is idle.  enabled since x\n", [line("HP-1", at(600)), line("HP-2", at(5))]);
  ok(r.cancelled === "HP-1" && r.p.removed === 1 && r.p.waiting === 1 && r.p.oldestMinutes === 5, "Mac: a printout stuck overnight is cancelled even right after a restart; a new one waits");
  r = await mac("printer HP now printing HP-3.  enabled since x\n\tSending data to printer.\n", [line("HP-3", at(45))]);
  ok(r.cancelled === "", "Mac: a long printout that is printing is left alone");
  r = await mac("printer HP now printing HP-4.  enabled since x\n\tWaiting for printer to become available.\n", [line("HP-4", at(45))]);
  ok(r.cancelled === "HP-4", "Mac: one that only looks like it is printing, on a printer that is off, is cancelled");
  r = await mac("printer HP is idle.  enabled since x\n", [line("HP-5", "a date in no known form")]);
  ok(r.cancelled === "" && r.p.waiting === 1, "Mac: with an unreadable time it is timed from when it was first seen");

  ok((await run("bad\0name", [])).ok === false, "undoing an update: a step that can't start at all is a failed step, not the end of it");

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(n + " checks passed");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
