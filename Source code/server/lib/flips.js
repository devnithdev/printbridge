// Both sides by hand: between the front sides and the back sides somebody has to
// turn the paper over. That wait lives here, so the sender's screen and the
// computer the printer is plugged into can both answer (the first answer
// counts), and a phone that falls asleep doesn't lose the back sides.
//
// Kept in memory, like held files: after a restart it is sent again.

const fs = require("fs");
const { db } = require("./store");
const { newId } = require("./ids");
const agents = require("./agents");
const jobs = require("./jobs");
const held = require("./held");

const MAX_AGE_MS = 60 * 60 * 1000;
const WATCHING_MS = 15 * 1000; // the sender's screen asks every 2 seconds while it waits
const flips = new Map(); // id -> { jobId, uploadId, storedPath, deviceId, ip, printerId, agentId, ..., answer }

// job: the front sides. storedPath: this wait's own copy of the file, so closing
// the sender's screen can't take it away. backPages: "7,3" (already checked).
function add({ job, uploadId, storedPath, backPages, ip, discardHeld = true }) {
  const flip = {
    id: newId("flip"),
    jobId: job.id,
    uploadId,
    discardHeld, // false: the same file still goes to another printer
    storedPath,
    fileName: job.fileName,
    label: job.label,
    deviceId: job.deviceId,
    ip,
    printerId: job.printerId,
    printerName: job.printerName,
    agentId: job.agentId,
    options: Object.assign({}, job.options, { pageRanges: backPages }),
    backs: backPages.split(",").length,
    createdAt: Date.now(),
    printed: false, // the front sides came out
    answer: "", // "continued", "stopped", "failed" or "expired": settled
  };
  flips.set(flip.id, flip);
  return flip;
}

// The wait is over without printing the backs: its copy goes.
function settle(flip, answer) {
  flip.answer = answer;
  if (flip.discardHeld && flip.uploadId) held.discard(flip.uploadId);
  fs.unlink(flip.storedPath, () => {});
}

// "printing" (the fronts), "turn" (waiting for somebody), or how it ended.
function stateOf(flip) {
  if (flip.answer) return flip.answer;
  if (!flip.printed) {
    const job = db.jobs.find((j) => j.id === flip.jobId);
    if (!job || job.status === "failed" || job.status === "cancelled") {
      flip.frontStatus = job ? job.status : "failed";
      settle(flip, "failed");
      return flip.answer;
    }
    if (job.status === "done") flip.printed = true;
  }
  return flip.printed ? "turn" : "printing";
}

// viewer: { deviceId, ip }. Only the sender and the printer's own computer.
function allowed(flip, viewer) {
  return flip.deviceId === viewer.deviceId || agents.isAt(flip.agentId, viewer.ip);
}

function view(flip, viewer) {
  const mine = flip.deviceId === viewer.deviceId;
  if (mine) flip.senderSeenAt = Date.now();
  return {
    id: flip.id,
    state: stateOf(flip),
    frontStatus: flip.frontStatus || "",
    fileName: flip.fileName,
    label: flip.label,
    printerName: flip.printerName,
    backs: flip.backs,
    mine,
    here: agents.isAt(flip.agentId, viewer.ip),
    // Sent from the printer's own computer, and that screen is still open: no second box there.
    senderHere: agents.isAt(flip.agentId, flip.ip) && Date.now() - (flip.senderSeenAt || 0) < WATCHING_MS,
  };
}

function find(id, viewer) {
  const flip = flips.get(String(id || ""));
  return flip && allowed(flip, viewer) ? flip : null;
}

// The ones waiting for somebody that this viewer may answer.
function waiting(viewer) {
  return [...flips.values()]
    .filter((f) => allowed(f, viewer) && stateOf(f) === "turn")
    .map((f) => view(f, viewer));
}

// Continue (yes) or Stop here. Throws a message when the backs can't go now; the
// wait then carries on, so it can be tried again.
function answer(flip, yes) {
  if (stateOf(flip) !== "turn") return;
  if (!yes) {
    settle(flip, "stopped");
    return;
  }
  const printer = agents.findPrinter(flip.printerId);
  if (!printer || !agents.canPrintTo(printer)) {
    throw new Error(printer && printer.broken ? "That printer is marked out of order." : "That printer is not available right now.");
  }
  if (!fs.existsSync(flip.storedPath)) {
    settle(flip, "failed");
    return;
  }
  const job = jobs.createJob({
    deviceId: flip.deviceId,
    label: flip.label,
    file: { originalName: flip.fileName, storedPath: flip.storedPath }, // the job's file from here on
    printer, // never another one: the paper is in this printer
    options: flip.options,
    allowFailover: false,
  });
  flip.answer = "continued";
  if (flip.discardHeld) held.discard(flip.uploadId);
  jobs.dispatch(job);
}

// "Clear this printer's queue": the back sides aren't sent either.
function clearPrinter(printerId) {
  for (const flip of flips.values()) if (!flip.answer && flip.printerId === printerId) settle(flip, "stopped");
}

// Nothing waits more than an hour. The answer is remembered for another hour, so
// a screen that comes back can still be told what happened.
function expire(now = Date.now()) {
  for (const flip of flips.values()) {
    if (flip.createdAt < now - 2 * MAX_AGE_MS) {
      if (!flip.answer) settle(flip, "expired");
      flips.delete(flip.id);
    } else if (flip.createdAt < now - MAX_AGE_MS && !flip.answer) {
      settle(flip, "expired");
    }
  }
}

module.exports = { add, find, view, waiting, answer, clearPrinter, expire };
