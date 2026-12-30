// Several files: the settings are chosen once for all of them, "Change" gives one file its own.
// And the What's new pop-up: Sinhala first, a language picked on the device kept, shown once.
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };
const PUBLIC = path.join(__dirname, "..", "server", "public");
const page = fs.readFileSync(path.join(PUBLIC, "app.js"), "utf8").replace(/\r\n/g, "\n");
const take = (name) => { const m = page.match(new RegExp("\n(function " + name + "\\([^)]*\\) \\{[\\s\\S]*?\n\\})")); assert(m, "app.js has no " + name); return m[1]; };

// ---- the print window's own code, without the drawing
const caps = (more) => Object.assign({ duplex: true, color: false, paperSizes: ["A4", "A5"] }, more);
const canon = { id: "c", name: "Canon", kind: "laser", online: true, capabilities: caps() };
const epson = { id: "e", name: "Epson", kind: "inkjet", online: true, capabilities: caps({ duplex: false, color: true }) };
const hp = { id: "h", name: "HP", kind: "laser", online: true, capabilities: caps() };
const w = vm.runInNewContext(`
  const HAND_FLIP = "by-hand", KINDS = { laser: {}, inkjet: {} }, OFFICE_SWAP = { inkjet: "laser", laser: "inkjet" };
  const blank = { focus() {}, querySelector: () => null }, $ = () => blank;
  const renderPrinterChoices = () => {}, renderFileList = () => {}, renderMoreSummary = () => {};
  let printers = [], pendingFiles = [], chosenPrinterId = null, activeIndex = 0, uploadCounter = 0;
  ${["defaultEntryOptions", "newEntry", "settingsEntry", "copyShared", "applyShared", "ownText", "leaveOwnScope", "changeOneFile", "backToAllFiles", "settingsChanged",
    "activeEntry", "updateEntryOption", "syncDefaultPrinters", "selectedPrinter", "printersFor", "commonAbilities", "clampEntryOptions", "printPlan"].map(take).join("\n")}
  let shared = newEntry({}), ownScope = false;
  ({
    open(list, names) { printers = list; pendingFiles = names.map((name) => newEntry({ name, status: "ready" })); shared = newEntry({}); ownScope = false; activeIndex = 0; chosenPrinterId = null; syncDefaultPrinters(); return pendingFiles; },
    set: (key, value) => updateEntryOption(settingsEntry(), key, value),
    printer(id) { const e = settingsEntry(); e.printerIds = new Set([id]); if (e === shared) chosenPrinterId = id; else e.customPrinters = true; clampEntryOptions(e); if (e === shared) applyShared(); },
    change: changeOneFile, back: backToAllFiles, tag: ownText,
    remove(e) { leaveOwnScope(); pendingFiles.splice(pendingFiles.indexOf(e), 1); activeIndex = 0; },
    now(list) { printers = list; syncDefaultPrinters(); },
    jobs: () => printPlan(pendingFiles, printersFor).map((j) => j.entry.name + ":" + j.printer.id + "x" + j.entry.options.copies).join(),
    settings: settingsEntry,
  })`, { Set, Object, Math, Number, Array });

let [a, b, c] = w.open([canon, epson, hp], ["a", "b", "c"]);
ok(w.jobs() === "", "nothing is sent anywhere until a printer is chosen");
w.printer("c"); w.set("copies", 2); w.set("staple", true);
ok(w.jobs() === "a:cx2,b:cx2,c:cx2" && c.options.staple, "the printer, 2 copies and the staple space chosen once reach every file");

w.change(b); w.printer("e"); w.set("copies", 3); w.set("color", "color");
ok(w.jobs() === "a:cx2,b:ex3,c:cx2" && a.options.color === "monochrome", "changing one file leaves the others alone");
ok(w.tag(b) === "Epson, 3 copies, colour" && w.tag(a) === "", "its tag says how it differs");
w.back(false); w.set("copies", 5); w.printer("h");
ok(w.jobs() === "a:hx5,b:ex3,c:hx5", "a later choice for all keeps that file's own settings");
w.change(b); w.back(true); w.set("copies", 1);
ok(w.jobs() === "a:hx1,b:hx1,c:hx1" && w.tag(b) === "", "\"Same as the others\" brings it back, and it follows them again");

w.change(a); w.back(false); w.set("copies", 4);
ok(w.jobs() === "a:hx4,b:hx4,c:hx4", "Change pressed and nothing changed: the file still follows the others");
w.change(a); w.set("copies", 9); w.back(false); w.printer("c");
ok(w.jobs() === "a:cx9,b:cx4,c:cx4", "a file with only its copies changed still goes to the printer chosen for all");
w.remove(b);
ok(w.jobs() === "a:cx9,c:cx4", "leaving a file out keeps the others' settings");
w.remove(c);
ok(w.settings() === a && w.jobs() === "a:cx9", "down to one file, its own settings are the ones shown");

[a, b] = w.open([canon, epson, hp], ["a", "b"]);
w.printer("c"); w.change(b); w.printer("e"); w.back(false);
w.now([canon, hp]);
ok(w.jobs() === "a:cx1", "a file whose own printer is gone isn't sent to another one by itself");
w.now([Object.assign({}, canon, { broken: true }), epson, hp]);
ok(!w.jobs().includes("a:"), "nor are the rest, when the printer for all is out of order");
[a, b] = w.open([canon], ["a", "b"]);
ok(w.jobs() === "a:cx1,b:cx1", "with one printer there is nothing to choose");

// ---- the pop-up
function popup(saved, first) {
  const el = (id) => ({ id, children: [], attrs: {}, hidden: true, appendChild(c) { this.children.push(c); }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, focus() {}, set innerHTML(v) { this.children = []; } });
  const els = {}, get = (id) => els[id] || (els[id] = el(id)), box = el("box");
  const buttons = ["si", "ta", "en"].map((l) => { const b = el(l); b.attrs["data-lang"] = l; return b; });
  get("whatsNewModal").querySelectorAll = () => buttons; get("whatsNewModal").querySelector = () => box;
  const store = Object.assign(first ? {} : { "printer-assist-name": "Dev" }, saved ? { "printbridge-language": saved } : {});
  const ctx = vm.createContext({ document: { getElementById: get, createElement: el, createTextNode: (t) => ({ textContent: t }) }, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } } });
  vm.runInContext(fs.readFileSync(path.join(PUBLIC, "whatsnew.js"), "utf8"), ctx);
  return { ctx, modal: get("whatsNewModal"), title: () => get("whatsNewTitle").textContent, cards: () => get("whatsNewList").children, ok: () => get("whatsNewOk").onclick(), buttons };
}
const V = "4.2.37", words = popup().ctx.WHATS_NEW[V];
let p = popup(); p.ctx.showWhatsNew(V);
ok(!p.modal.hidden && p.title() === words.si.title && p.cards().length === 3, "What's new opens in Sinhala, one card for each change");
p.buttons[1].onclick(); const tamil = p.title(); p.buttons[2].onclick();
ok(tamil === words.ta.title && p.title() === words.en.title, "the buttons switch to Tamil and English");
p.ok(); p.ctx.showWhatsNew(V);
ok(p.modal.hidden, "it shows once on each device");
p = popup("ta"); p.ctx.showWhatsNew(V);
ok(p.title() === words.ta.title, "a language picked on the device is kept");
p = popup("", true); p.ctx.showWhatsNew(V);
ok(p.modal.hidden, "first-time visitors don't see it");
p = popup("en"); p.ctx.showWhatsNew("4.2.35");
ok(p.cards().length === 4, "older notes, without pictures, still show");
for (const l of ["si", "ta", "en"]) assert(words[l].items.every((i) => i.length === 3 && p.ctx.WHATS_NEW_ICONS[i[0]] && i[1] && i[2]), l);
ok(/data-lang="si"[\s\S]*data-lang="ta"[\s\S]*data-lang="en"/.test(fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8")), "Sinhala, Tamil, English in that order, each with its picture and words");
console.log(n + " checks passed");
