// The problem report: everything whoever looks after this computer needs, in
// one text file saved from the Check page. It works with the website down.

const fs = require("fs");
const os = require("os");
const path = require("path");
const P = require("./paths");
const B = require("./brand");
const { VERSION } = require("./version");

const LOGS = ["office-printing", "website", "printer", "printouts", "updates"];

function lastLines(file, count) {
  try {
    const text = fs.readFileSync(file, "utf8");
    return text.split(/\r?\n/).filter(Boolean).slice(-count).join("\n");
  } catch (err) {
    return "(nothing yet)";
  }
}

// What a report must not carry: the names of printed files, people's Windows
// or Mac account names, and anything that looks like a key.
function redact(line, log) {
  let out = line;
  // printouts.log quotes the document's name ("PrintBridge" is only the printer).
  // From the first quote to the last, so a quote inside a name hides nothing less.
  if (log === "printouts" && !out.includes('"' + B.NAME + '" printer')) out = out.replace(/".*"/, '"(hidden)"');
  // printer.log: "Job <id> for <printer> - <file name>"
  if (log === "printer") out = out.replace(/(\bJob \S+ for .*?) - .*$/, "$1 - (hidden)");
  return out
    .replace(/(not sent[\\/]+)[^'"\r\n]*/g, "$1(hidden)")
    .replace(/([\\/](?:Users|home)[\\/]+)[^\\/'"\r\n]+/gi, "$1(user)")
    .replace(/[A-Za-z0-9_+=-]{32,}/g, "(hidden)");
}

const plain = (html) => String(html || "")
  .replace(/<[^>]+>/g, "")
  .replace(/&(amp|lt|gt|quot|middot|#39);/g, (m, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', middot: "-", "#39": "'" }[e]));

// rows: the Check page's own, { ok, title, detail }.
function build(settings, rows) {
  const out = [
    B.NAME + " problem report",
    "Made: " + new Date().toLocaleString(),
    "Version: " + VERSION,
    "Computer: " + os.hostname() + " (" + settings.role + ")",
    "System: " + os.type() + " " + os.release() + " " + os.arch() + ", on for " + Math.round(os.uptime() / 3600) + " hours",
    "Printed file names and account names are hidden. Computer names, printer names and network addresses are included.",
    "",
    "== Checks ==",
  ];
  for (const r of rows) {
    out.push((r.ok === true ? "[ok]      " : r.ok === false ? "[PROBLEM] " : "[?]       ") + plain(r.title) + (r.detail ? " - " + plain(r.detail) : ""));
  }
  const state = [["status.json", P.STATUS_FILE], ["printer status", path.join(P.PRINTER_DIR, "status.json")]];
  for (const [label, file] of state) {
    const value = P.readJson(file);
    if (value) out.push("", "== " + label + " ==", JSON.stringify(value, null, 1));
  }
  try {
    const result = require("./updater").report().result;
    if (result && Object.keys(result).length) out.push("", "== last update ==", JSON.stringify(result, null, 1));
  } catch (err) {
    /* no updater information */
  }
  const text = out.map((l) => redact(l)).join("\n");
  const logs = LOGS.map((name) => "\n\n== " + name + ".log ==\n" +
    lastLines(path.join(P.LOG_DIR, name + ".log"), 100).split("\n").map((l) => redact(l, name)).join("\n"));
  return text + logs.join("") + "\n";
}

function fileName() {
  return B.NAME + "-report-" + os.hostname().replace(/[^A-Za-z0-9-]+/g, "-") + "-" + new Date().toISOString().slice(0, 10) + ".txt";
}

module.exports = { build, fileName, redact, lastLines };
