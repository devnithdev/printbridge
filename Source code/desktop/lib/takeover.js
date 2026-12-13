// "Make this the main computer", on the standby computer: it carries on as the
// printing website from its copy of the main computer's settings (kept by
// agent/lib/standbycopy.js). Same website id, so the other computers follow and
// keep their connections, printers and settings.

const fs = require("fs");
const path = require("path");
const P = require("./paths");
const B = require("./brand");
const durable = require("../../agent/lib/durable");
const { usable, COPY_FILE, KEY_FILE } = require("../../agent/lib/standbycopy");

const STATUS_NOTE = () => path.join(P.PRINTER_DIR, "standby-status.json");
// What the website keeps; whatever is there now is moved aside, never deleted.
// (it-contact-setup.json: one left from when this computer was a main computer
// would replace the copy's IT contact the next time the website starts.)
const WEBSITE_FILES = ["db.json", "website-id.json", "printer-settings.json", "remote.json", "claim.json", "stepped-down.json", "it-contact-setup.json"];

// The copy is used up.
function forgetCopy() {
  for (const file of [COPY_FILE(P.WEBSITE_DIR), KEY_FILE(P.WEBSITE_DIR), STATUS_NOTE()]) durable.removeJson(file);
}

// The copy, or null. Throws when it is there but this account can't open it.
function readCopy() {
  const read = durable.readJsonChecked(COPY_FILE(P.WEBSITE_DIR));
  if (!read.value && read.unreadable) throw new Error("Run this as an administrator: the standby copy can't be opened.");
  return usable(read.value) ? read.value : null;
}

// Is the main computer still answering? Its address as this computer last knew
// it, then a question to the whole network.
async function findMain(copy) {
  const find = require("../../agent/lib/find");
  for (const address of [copy.website, copy.from && copy.from.address]) {
    let url;
    try { url = new URL(address); } catch (err) { continue; }
    const about = await find.identify(url.hostname, parseInt(url.port, 10) || 80);
    if (about && about.id === copy.serverId) return about;
  }
  return (await find.askNetwork({ waitMs: 2500 })).find((f) => f.id === copy.serverId) || null;
}

// Writes the website's files from the copy and makes this the main computer.
// If anything fails, everything is put back as it was.
async function apply(copy, now = Date.now()) {
  const settings = P.readSettings();
  const recordPath = path.join(P.DATA_DIR, "install-record.json");
  const hadRecord = fs.existsSync(recordPath);
  const oldRecord = hadRecord ? fs.readFileSync(recordPath, "utf8") : null;
  const aside = path.join(P.WEBSITE_DIR, "before-takeover-" + now);
  const moved = [];
  const written = [];
  const website = (name) => path.join(P.WEBSITE_DIR, name);
  const write = (name, value) => { written.push(name); durable.writeJson(website(name), value); };
  try {
    for (const name of WEBSITE_FILES) {
      for (const file of [name, name + ".bak"]) {
        if (!fs.existsSync(website(file))) continue;
        fs.mkdirSync(aside, { recursive: true });
        fs.renameSync(website(file), path.join(aside, file));
        moved.push(file);
      }
    }
    write("db.json", Object.assign({}, copy.db, { serverId: copy.serverId, jobs: [], helpAlerts: [], standby: null, standbyOff: [] }));
    write("website-id.json", { id: copy.serverId });
    write("printer-settings.json", copy.printerSettingsFile || {});
    if (copy.remote) write("remote.json", copy.remote);
    written.push("claim.json");
    await require("./configure").applyChoices({ role: "main", name: settings.name, takeover: "1", server: "" });
    // Later than the old main computer's claim even if the two clocks differ.
    write("claim.json", { at: Math.max(now, (Number(copy.claimAt) || 0) + 1) });
  } catch (err) {
    // Only what was written here: a file that couldn't be moved is still the old one.
    for (const name of written) durable.removeJson(website(name));
    for (const file of moved) fs.renameSync(path.join(aside, file), website(file));
    try { fs.rmdirSync(aside); } catch (e) { /* leave non-empty backup intact */ }
    if (hadRecord) { try { fs.writeFileSync(recordPath, oldRecord); } catch (e) { /* fine */ } }
    else { try { fs.unlinkSync(recordPath); } catch (e) { /* fine */ } }
    P.writeSettings(settings);
    throw err;
  }
  // The address the printouts part remembered was the old main computer's.
  P.removeJson(path.join(P.OUTBOX_DIR, "server.json"));
  forgetCopy();
}

// Lets other devices reach the page (the same rules Setup adds on a main
// computer), then starts everything again in its new part.
async function restartAsMain() {
  const { run } = require("./win");
  let firewall = true;
  for (const [what, protocol, port] of [["port " + P.PORT, "TCP", P.PORT], ["finding it", "UDP", P.DISCOVERY_PORT]]) {
    const name = "name=" + P.TASK_NAME + " (" + what + ")";
    await run("netsh.exe", ["advfirewall", "firewall", "delete", "rule", name]);
    const r = await run("netsh.exe", ["advfirewall", "firewall", "add", "rule", name, "dir=in", "action=allow", "protocol=" + protocol, "localport=" + port, "profile=any"]);
    firewall = firewall && r.ok;
  }
  const control = require("./control");
  await control.stopRunning();
  if (P.readRecord().startupTask) {
    const service = require("./service");
    await service.startNow();
    await service.startForSignedInUsers(process.execPath);
  } else {
    control.startInBackground();
  }
  const find = require("../../agent/lib/find");
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    up = !!(await find.identify("127.0.0.1", P.PORT));
  }
  return { firewall, up };
}

// deps replaces the windows, the network and the restart in the tests.
async function run(deps) {
  const win = require("./win");
  const d = Object.assign({
    say: (text) => win.showMessage(B.NAME, text),
    ask: (text) => win.askYesNo(B.NAME, text),
    findMain,
    restart: restartAsMain,
    open: (url) => win.run("explorer.exe", [url]), // as the person, not as the administrator
    hasOffice: () => !!require("./libreoffice").findSoffice(),
  }, deps);
  if (!P.IS_WINDOWS && !deps) {
    console.log("The standby computer has to be a Windows computer.");
    return false;
  }
  try {
    if (P.readSettings().role === "main") {
      await d.say("This is already the main computer. Nothing was changed.");
      return false;
    }
    const copy = readCopy();
    if (!copy) {
      await d.say("This computer isn't the standby, so there is nothing to take over from. Nothing was changed.\n\n" +
        "Choose the standby on the main computer: Printers & setup, Computers with printers.");
      return false;
    }
    const main = (copy.from && copy.from.name) || "the main computer";
    const from = new Date(copy.at).toLocaleString();
    const answering = await d.findMain(copy);
    const question = answering
      ? main + " is still working.\n\nMove the main computer here anyway? " + main + " then switches to sharing its printers. Anything waiting to print is lost."
      : "Make this computer the main computer?\n\nDo this only if " + main + " is broken or switched off. Anything that was waiting to print there is lost.";
    if (!(await d.ask(question + "\n\nThis uses the copy of its settings from " + from + "."))) return false;
    await apply(copy);
    // From here it is the main computer, whatever happens to the restart.
    const done = await d.restart().catch(() => ({ up: false, firewall: true }));
    // Again: a main computer that was still on may have sent a fresh copy
    // before this computer's old parts were stopped.
    forgetCopy();
    if (done.up) await d.open("http://localhost:" + P.PORT + "/poster.html");
    await d.say("This computer is now the main computer." +
      (done.up ? " The sign for the wall has opened: print it, because the address has changed." : "\n\nThe printing page hasn't answered yet. Restart this computer, then open \"Check " + B.NAME + "\".") +
      (done.firewall ? "" : "\n\nWindows Firewall couldn't be set. Run " + B.NAME + " Setup on this computer so other devices can reach it.") +
      (d.hasOffice() ? "" : "\n\nWord, Excel and PowerPoint files and photos can't be printed yet: install LibreOffice (free, from libreoffice.org) on this computer."));
    return true;
  } catch (err) {
    await d.say("That didn't work, and this computer was left as it was.\n\n" + err.message);
    return false;
  }
}

module.exports = { run, apply, readCopy, findMain };
