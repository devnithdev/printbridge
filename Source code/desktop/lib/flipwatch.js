// "Now turn the paper over" on the computer the printer is plugged into: asks the
// printing website whether a "both sides by hand" print is waiting for that
// here, and opens its box in the browser (see server/lib/flips.js).

const P = require("./paths");
const { openInBrowser } = require("./win");

const EVERY_MS = 5000;

// findWebsite and get are the printouts part's own; get answers { status, json }.
function watcher({ findWebsite, get, open = openInBrowser }) {
  const opened = new Set(); // each box is opened once
  return async function check() {
    if (P.readSettings().role === "client") return; // no printer of its own
    const base = await findWebsite(false);
    if (!base) return;
    const answer = await get(base + "/api/flips");
    if (!answer || answer.status !== 200 || !Array.isArray(answer.json)) return; // an older main computer
    for (const flip of answer.json) {
      // Sent from this computer, with that screen still open: it is showing it.
      if (!flip || !flip.here || flip.senderHere || !/^flip_[a-f0-9]+$/.test(flip.id) || opened.has(flip.id)) continue;
      opened.add(flip.id);
      open(base + "/?flip=" + flip.id);
    }
  };
}

function start(findWebsite, get) {
  const check = watcher({ findWebsite, get });
  let busy = false;
  return setInterval(() => {
    if (busy) return;
    busy = true;
    check().catch(() => {}).then(() => { busy = false; });
  }, EVERY_MS);
}

module.exports = { start, watcher };
