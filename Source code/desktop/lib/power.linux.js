// Linux half of remembering, applying and restoring this computer's power
// settings - see power.js. Uses systemd, which every supported Linux
// (Ubuntu, Debian, Mint, Raspberry Pi OS) runs:
//   - keep awake: the sleep targets are "masked", so neither the desktop's
//     own idle timer nor anything else can put the computer to sleep.
//   - the lid: a small logind setting file tells the computer to ignore the
//     lid closing ("keep working"), or is left out ("sleep", the usual).
// Only what this program changes is remembered and put back: targets that
// were already masked before stay masked when PrintBridge is removed.

const fs = require("fs");
const path = require("path");
const P = require("./paths");
const { run } = require("./win"); // a plain command runner, despite the file's name - see win.js
const B = require("./brand");

const FILE = path.join(P.DATA_DIR, "power-before.json");
const TARGETS = ["sleep.target", "suspend.target", "hibernate.target", "hybrid-sleep.target"];
const LID_DIR = process.env.OP_LOGIND_DIR || "/etc/systemd/logind.conf.d";
const LID_FILE = path.join(LID_DIR, "printbridge.conf");
const LID_TEXT = "# Written by " + B.NAME + ": keep working when the lid is closed. Removed when " + B.NAME + " is removed.\n" +
  "[Login]\nHandleLidSwitch=ignore\nHandleLidSwitchExternalPower=ignore\nHandleLidSwitchDocked=ignore\n";

// "masked" for each target that already is, so restore() leaves those alone.
async function maskedTargets() {
  const r = await run("systemctl", ["is-enabled"].concat(TARGETS));
  const states = String(r.stdout || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return TARGETS.filter((t, i) => states[i] === "masked");
}

async function save() {
  if (fs.existsSync(FILE)) {
    console.log("Power settings from before " + B.NAME + " were already noted.");
    return;
  }
  const before = { masked: await maskedTargets(), lidFile: fs.existsSync(LID_FILE) };
  P.ensureDirs();
  fs.writeFileSync(FILE, JSON.stringify(before, null, 2));
  console.log("Noted this computer's power settings, to put back if " + B.NAME + " is ever removed.");
}

// choices: { keepAwake: boolean, lidAction: "stay-awake" | "sleep" } - the
// same as power.mac.js, so the setup wizard needs nothing different.
async function apply(choices) {
  const keepAwake = !!(choices && choices.keepAwake);
  const stayAwakeAtLid = !choices || choices.lidAction !== "sleep";
  const messages = [];

  if (keepAwake) {
    const r = await run("systemctl", ["mask"].concat(TARGETS));
    if (!r.ok) messages.push("Couldn't stop this computer from going to sleep (" + (r.stderr || r.stdout || "systemctl didn't run").trim().slice(0, 200) + ").");
  } else {
    const before = P.readJson(FILE) || { masked: [] };
    const ours = TARGETS.filter((t) => !(before.masked || []).includes(t));
    if (ours.length) await run("systemctl", ["unmask"].concat(ours));
  }

  try {
    if (stayAwakeAtLid) {
      fs.mkdirSync(LID_DIR, { recursive: true });
      fs.writeFileSync(LID_FILE, LID_TEXT);
    } else {
      fs.rmSync(LID_FILE, { force: true });
    }
    // logind reads it again without logging anyone out.
    await run("systemctl", ["kill", "-s", "HUP", "systemd-logind"]);
  } catch (err) {
    messages.push("Couldn't set what happens when the lid closes (" + err.message + ").");
  }

  return messages.length
    ? { ok: false, message: messages.join(" ") }
    : { ok: true, message: "Applied this computer's power settings." };
}

async function restore() {
  const before = P.readJson(FILE);
  if (!before) return; // Setup never changed them on this computer
  const ours = TARGETS.filter((t) => !(before.masked || []).includes(t));
  if (ours.length) await run("systemctl", ["unmask"].concat(ours));
  if (!before.lidFile) {
    try { fs.rmSync(LID_FILE, { force: true }); } catch (err) { /* harmless */ }
    await run("systemctl", ["kill", "-s", "HUP", "systemd-logind"]);
  }
  try { fs.rmSync(FILE, { force: true }); } catch (err) { /* harmless */ }
  console.log("Put this computer's power settings back the way they were.");
}

module.exports = { save, restore, apply, TARGETS, LID_FILE };
