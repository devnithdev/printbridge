// "Contact IT" and the problem report: what may be saved, that only the main computer can change it, that it is kept
// across restarts and copied to each computer, and that a report carries no file names, account names or keys.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), http = require("http"), { fork } = require("child_process");
const ROOT = path.join(__dirname, "..");
const NODE_PATH = [path.join(ROOT, "agent", "node_modules"), path.join(ROOT, "server", "node_modules"), process.env.NODE_PATH || ""].join(path.delimiter);
const PORT = 3726, BASE = "http://127.0.0.1:" + PORT;
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const home = fs.mkdtempSync(path.join(os.tmpdir(), "pbit-"));
process.env.OP_DATA_DIR = path.join(home, "pc");
const rules = require(ROOT + "/server/public/itcontact");
const mine = require(ROOT + "/desktop/lib/itcontact");
const report = require(ROOT + "/desktop/lib/report");
const P = require(ROOT + "/desktop/lib/paths");

// ---- the rules
const good = { name: "Nimal (IT)", phone: "+94 77 123 4567", whatsapp: "+94 (77) 123-4567", email: "it@example.com" };
const c = rules.clean(good);
ok(c.phone === "+94771234567" && c.whatsapp === "+94771234567" && c.email === "it@example.com", "numbers are tidied");
ok(rules.clean({ name: " ", phone: "" }) === null && rules.clean(undefined) === null, "empty boxes mean no contact");
for (const bad of [{ name: "Only a name" }, { phone: "call me" }, { phone: "123" }, { whatsapp: "0771234567" }, { email: "javascript:alert(1)" }, { email: "a@b.com?cc=x@y.com" }, { email: "a@b.com&body=x" }]) {
  assert.throws(() => rules.clean(bad), undefined, JSON.stringify(bad));
}
ok(true, "unusable numbers and addresses are refused");
const l = rules.links(c, "printer & jam\n#1");
ok(l.map((x) => x.href.split(/[:?]/)[0]).join() === "tel,https,mailto" && l[1].href === "https://wa.me/94771234567?text=printer%20%26%20jam%0A%231" &&
  l[2].href.startsWith("mailto:it@example.com?subject=PrintBridge%20problem&body=printer%20%26%20jam%0D%0A%231"), "call, WhatsApp and email links, with the message encoded");
ok(rules.links(c, "x".repeat(899) + "\u{1F600}").length === 3, "a long message is cut without breaking the links");
ok(mine.block(null) === "" && !mine.block({ name: "<img src=x>", phone: "+94771234567", whatsapp: "", email: "" }).includes("<img"), "nothing set shows nothing; a name can't add to the page");

// ---- the report
ok(report.redact('[t] Sent "Salary "final" 2026.xlsx" to the print page (http://pc:3000).', "printouts") === '[t] Sent "(hidden)" to the print page (http://pc:3000).', "printed names are hidden, quotes inside them too");
ok(/Watching .*"PrintBridge" printer/.test(report.redact('Watching for printouts sent to the "PrintBridge" printer.', "printouts")), "...but not the printer's own name");
ok(report.redact("[t] Job j1 for Canon LBP6230 - Pay slip - May.pdf", "printer") === "[t] Job j1 for Canon LBP6230 - (hidden)", "the file name on a job line is hidden");
ok(!/Amara|abcdef0123456789abcdef|Pay slip/.test(report.redact("at C:\\Users\\Amara Perera\\x and /Users/Amara/y token abcdef0123456789abcdef0123456789 C:\\d\\not sent\\Pay slip 17.pdf")), "account names, keys and kept copies are hidden");
P.ensureDirs();
fs.writeFileSync(path.join(P.LOG_DIR, "printouts.log"), '[t] Couldn\'t reach the printing website, so "Secret plan" was not sent.\r\n');
fs.writeFileSync(path.join(P.LOG_DIR, "printer.log"), "[t] Job j2 for Canon - Secret plan.pdf\r\n");
const text = report.build({ role: "client" }, [{ ok: false, title: "The printing website can&#39;t be found", detail: "Make <b>sure</b>" }]);
ok(text.includes("[PROBLEM] The printing website can't be found - Make sure") && text.includes("Couldn't reach") && !text.includes("Secret plan"), "the report has the checks and the logs, without file names");

// ---- a real website
const web = (data) => fork(path.join(ROOT, "server", "server.js"), [], { silent: true, env: Object.assign({}, process.env, { NODE_PATH, PORT: String(PORT), PRINT_DATA_DIR: data || path.join(home, "web"), PRINT_UPLOAD_DIR: path.join(home, "up"), NO_DISCOVERY: "1" }) });
const up = async () => { for (let i = 0; i < 50; i++) { try { await fetch(BASE + "/api/office-printing"); return; } catch (e) { await sleep(200); } } throw new Error("the website didn't start"); };
const save = (body, host) => new Promise((resolve, reject) => {
  const data = JSON.stringify(body);
  const headers = { "content-type": "application/json", "content-length": Buffer.byteLength(data) };
  if (host) headers.host = host;
  const r = http.request(BASE + "/api/manage/it-contact", { method: "POST", headers }, (res) => { let t = ""; res.on("data", (d) => (t += d)); res.on("end", () => resolve({ status: res.statusCode, body: t })); });
  r.on("error", reject);
  r.end(data);
});
const get = async (route) => (await fetch(BASE + route)).json();

(async () => {
  let child = web();
  try {
    await up();
    ok((await get("/api/it-contact")).canEdit === true && (await get("/api/hello")).itContact === null, "nobody is set at first; the main computer may set it");
    ok((await save(good, "192.168.1.20:" + PORT)).status === 403 && (await get("/api/it-contact")).contact === null, "another computer can't change it");
    ok((await save({ phone: "nope" })).status === 400, "a bad number is refused with a message");
    ok((await save(good)).status === 200 && (await get("/api/hello")).itContact.phone === "+94771234567", "saved, and sent to the print page");

    await sleep(600); // the list is written a moment after a change
    child.kill();
    await sleep(500);
    child = web();
    await up();
    ok((await get("/api/it-contact")).contact.name === "Nimal (IT)", "still there after a restart");

    ok((await mine.refresh(BASE)).email === "it@example.com" && fs.existsSync(mine.FILE()), "this computer keeps a copy");
    ok((await mine.refresh("http://127.0.0.1:1")).email === "it@example.com", "...which stays while the website can't be reached");
    await save({});
    ok((await mine.refresh(BASE)) === null && mine.cached() === null, "...and goes when IT is cleared");
    P.writeJson(mine.FILE(), { phone: "javascript:alert(1)" });
    ok(mine.cached() === null, "a tampered copy is not shown");

    // ---- typed into Setup on the main computer
    const { applyChoices } = require(ROOT + "/desktop/lib/configure");
    const setup = (more) => applyChoices(Object.assign({ role: "main", name: "Front desk" }, more));
    const restart = async () => { await sleep(600); child.kill(); await sleep(500); child = web(P.WEBSITE_DIR); await up(); return (await get("/api/it-contact")).contact; };
    await setup({ itchanged: "1", itname: "Typed in Setup", itphone: "077 123 4567", itwhatsapp: "", itemail: "" });
    ok((await restart()).phone === "0771234567", "the contact typed into Setup reaches the website");
    await save({ name: "Changed later", phone: "+94770000000" });
    await setup({}); // an update: the boxes weren't touched
    ok((await restart()).name === "Changed later", "...once: a later change, and an update, leave it alone");
    await setup({ itchanged: "1", itname: "", itphone: "bad" });
    ok((await restart()).name === "Changed later", "something unusable changes nothing");
    await setup({ itchanged: "1" });
    ok((await restart()) === null, "emptying Setup's boxes clears it");

    const answers = path.join(home, "it.txt"), report = path.join(home, "it.ini");
    const check = (text) => new Promise((resolve) => {
      fs.writeFileSync(answers, Buffer.from("\ufeff" + text, "utf16le"));
      fork(path.join(ROOT, "desktop", "main.js"), ["check-contact", answers, report], { silent: true }).on("exit", () => resolve(fs.readFileSync(report, "utf16le")));
    });
    ok(/error=\r\n/.test(await check("itname=Nimal\r\nitphone=+94 77 123 4567\r\n")) && /error=.*country code/.test(await check("itwhatsapp=0771234567\r\n")), "Setup is told what is wrong with what was typed");
  } finally {
    child.kill();
  }
  // ---- the report saved from the printing page
  const pageCode = fs.readFileSync(path.join(ROOT, "server", "public", "app.js"), "utf8").match(/function pageReport\(\) \{[\s\S]*?\r?\n\}/)[0];
  const saved = require("vm").runInNewContext(pageCode + "; pageReport()", {
    siteVersion: "9", myName: () => "Nimal", window: { location: { origin: "http://pc:3000" } }, liveUpdatesBroken: true,
    navigator: { userAgent: "TestBrowser" }, $: () => ({ value: " Stuck " }),
    printers: [{ label: "Desk", computerName: "FRONT", online: false }, { name: "Canon", online: true, problem: "Paper jam" }],
  });
  ok(/From: Nimal/.test(saved) && /website: lost/.test(saved) && /Desk \(on FRONT\): offline\r\nCanon: Paper jam/.test(saved) && /\r\nStuck\r\n/.test(saved),
    "the printing page's report says who, what's wrong and how each printer is");
  console.log(n + " checks passed");
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
