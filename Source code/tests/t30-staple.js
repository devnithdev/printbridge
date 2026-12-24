// Staple space and left margin: only jobs of more than one sheet are changed; the clear corner is the top left as the page is shown
// (also on turned pages), the matching corner on back sides; the website changes the job's copy and says so when it can't.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert");
const ROOT = path.join(__dirname, "..");
const NODE_PATH = [path.join(ROOT, "server", "node_modules"), process.env.NODE_PATH || ""].join(path.delimiter);
const { PDFDocument, PDFName, PDFRawStream, degrees, decodePDFRawStream } = require(path.join(ROOT, "server", "node_modules", "pdf-lib"));
const { addStapleSpace, SPACE, MARGIN } = require(path.join(ROOT, "server", "lib", "staple.js"));
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };

async function make(count, turn = 0, w = 595, h = 842) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i++) { const p = doc.addPage([w, h]); p.drawRectangle({ x: 0, y: 0, width: w, height: h }); p.setRotation(degrees(turn)); }
  return Buffer.from(await doc.save());
}

// For each page: the gaps left at [left, top, right, bottom] as the page is shown, or null if untouched.
async function gaps(bytes) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const first = doc.context.lookup(page.node.Contents().get(0));
    const text = first instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(first).decode()).toString() : "";
    const m = /([\d.]+) 0 0 [\d.]+ (-?[\d.]+) (-?[\d.]+) cm/.exec(text);
    if (!m || Number(m[1]) === 1) return null; // the drawing commands of the page itself use "1 0 0 1 .. cm"
    const [k, tx, ty] = m.slice(1).map(Number), { width, height } = page.getCropBox();
    let g = [tx, height - ty - k * height, width - tx - k * width, ty]; // as stored: left, top, right, bottom
    for (let r = page.getRotation().angle; r > 0; r -= 90) g = [g[3], g[0], g[1], g[2]]; // turned clockwise
    return g.map((v) => (v >= MARGIN - 0.1 ? "wide" : v >= SPACE - 0.1 ? "gap" : v < 0.1 ? "-" : "small")).join(" ");
  });
}

const FRONT = "gap gap - -"; // left and top clear

(async () => {
  ok(await addStapleSpace(await make(1), { staple: true, sides: "one-sided" }) === null, "one page is left alone");
  ok(await addStapleSpace(await make(2), { staple: true, sides: "two-sided-long-edge" }) === null, "two pages on one sheet are left alone");
  ok(await addStapleSpace(await make(5), { staple: true, pageRanges: "3", sides: "one-sided" }) === null, "one chosen page is left alone");

  for (const turn of [0, 90, 180, 270]) {
    const got = await gaps(await addStapleSpace(await make(2, turn), { staple: true, sides: "one-sided" }));
    // Sideways pages too: the gaps are read as the page is shown.
    ok(got.every((g) => g === FRONT), "top left is clear on a page turned " + turn + ": " + got[0]);
  }

  const long = await gaps(await addStapleSpace(await make(4), { staple: true, sides: "two-sided-long-edge" }));
  ok(long[0] === FRONT && long[1] === "- gap gap -", "long edge: the back is clear at the top right");
  const short = await gaps(await addStapleSpace(await make(4), { staple: true, sides: "two-sided-short-edge" }));
  ok(short[1] === "gap - - gap", "short edge: the back is clear at the bottom left");
  const hand = await gaps(await addStapleSpace(await make(5), { staple: true, pageRanges: "1,3,5", sides: "one-sided", backPages: "4,2" }));
  ok(hand[0] === FRONT && hand[4] === FRONT && hand[1] === "- gap gap -" && hand[3] === "- gap gap -", "by hand: fronts and backs each clear their own corner");

  // The left margin: 2 cm down the left, on the same edge of the paper on the back of a sheet.
  const margin = (count, more, turn) => make(count, turn).then((pdf) => addStapleSpace(pdf, Object.assign({ margin: true, sides: "one-sided" }, more)));
  ok(await addStapleSpace(await make(3), { sides: "one-sided" }) === null, "nothing asked for: left alone");
  ok(await margin(1) === null, "margin: one page is left alone");
  const side = await gaps(await margin(2));
  ok(side.every((g) => g === "wide gap - gap"), "margin: 2 cm clear on the left, the page halfway down: " + side[0]);
  for (const turn of [90, 180, 270]) {
    const turned = await gaps(await margin(2, {}, turn));
    const want = turn === 180 ? "wide gap - gap" : "wide small - small";
    ok(turned.every((g) => g === want), "margin on a page turned " + turn + ": still the left as shown: " + turned[0]);
  }
  const mlong = await gaps(await margin(4, { sides: "two-sided-long-edge" }));
  ok(mlong[0] === "wide gap - gap" && mlong[1] === "- gap wide gap", "margin, long edge: the back has it on the right");
  const mshort = await gaps(await margin(4, { sides: "two-sided-short-edge" }));
  ok(mshort[1] === "wide gap - gap", "margin, short edge: the back has it on the left");
  const mhand = await gaps(await margin(4, { pageRanges: "1,3", backPages: "4,2" }));
  ok(mhand[0] === "wide gap - gap" && mhand[1] === "- gap wide gap", "margin, by hand: the backs have it on the right");
  const both = await gaps(await margin(2, { staple: true }));
  ok(both.every((g) => g === "wide wide - -"), "both: the left strip and the top corner clear: " + both[0]);
  const bothBack = await gaps(await margin(4, { staple: true, sides: "two-sided-long-edge" }));
  ok(bothBack[1] === "- wide wide -", "both, long edge: the back is clear at the top and the right");

  // Awkward files: pages sharing one content list or note, a crop box bigger than the paper, a damaged page.
  const lib = require(path.join(ROOT, "server", "node_modules", "pdf-lib"));
  const odd = await PDFDocument.create();
  const [a, b] = [odd.addPage([595, 842]), odd.addPage([595, 842])];
  const shared = odd.context.register(odd.context.obj([odd.context.register(odd.context.contentStream([lib.rectangle(0, 0, 10, 10)]))]));
  const note = odd.context.register(odd.context.obj({ Type: "Annot", Subtype: "Square", Rect: [0, 0, 100, 100] }));
  for (const p of [a, b]) { p.node.set(PDFName.of("Contents"), shared); p.node.set(PDFName.of("Annots"), odd.context.obj([note])); p.setCropBox(-100, -100, 795, 1042); }
  const even = await PDFDocument.load(await addStapleSpace(await odd.save(), { staple: true, sides: "one-sided" }));
  ok(even.getPages().every((p) => p.node.Contents().size() === 3), "a shared content list is shrunk once per page");
  const rects = even.getPages().map((p) => p.node.Annots().lookup(0).get(PDFName.of("Rect")).asArray().map((v) => Math.round(v.asNumber())).join(" "));
  ok(rects[0] === rects[1] && rects[0] === "34 0 128 94", "a shared note moves once, measured from the paper's own corner: " + rects[0]);
  const whole = Buffer.from(await (await PDFDocument.load(await make(2))).save({ useObjectStreams: false })).toString("latin1");
  const damaged = Buffer.from(whole.replace(/\n3 0 obj\n<</, "$& ) "), "latin1");
  ok(await addStapleSpace(damaged, { staple: true, sides: "one-sided" }).then(() => false, () => true), "a damaged file is refused, not printed with a part missing");

  // The website: the job's copy is changed, and a file that can't be changed is refused.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pbst-"));
  const PORT = 3733, base = "http://127.0.0.1:" + PORT;
  const server = require("child_process").fork(path.join(ROOT, "server", "server.js"), [], { silent: true, env: Object.assign({}, process.env, { NODE_PATH, PORT: String(PORT), PRINT_DATA_DIR: path.join(home, "web"), PRINT_UPLOAD_DIR: path.join(home, "web", "up"), NO_DISCOVERY: "1" }) });
  const WebSocket = require(path.join(ROOT, "server", "node_modules", "ws"));
  let ws;
  try {
    let cookie = "";
    const call = async (route, options = {}) => {
      const res = await fetch(base + route, Object.assign(options, { headers: Object.assign({ cookie }, options.headers) }));
      cookie = cookie || (res.headers.get("set-cookie") || "").split(";")[0];
      return res;
    };
    const json = (body) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    for (let i = 0; i < 300; i++) { try { await call("/api/printers"); break; } catch (e) { await new Promise((r) => setTimeout(r, 50)); } }
    const token = (await (await call("/api/manage/computers", json({ name: "Front" }))).json()).token;
    const sent = new Promise((resolve) => {
      ws = new WebSocket("ws://127.0.0.1:" + PORT + "/agent");
      ws.on("open", () => ws.send(JSON.stringify({ type: "hello", token, platform: "win32 10", printers: [{ name: "P", capabilities: null }] })));
      ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.type === "job") resolve(m); });
    });
    let printers = [];
    while (!printers.length) printers = await (await call("/api/printers")).json();
    const upload = async (bytes) => (await (await call("/api/uploads/printout?name=A.pdf", { method: "POST", headers: { "content-type": "application/pdf" }, body: bytes })).json()).upload.id;

    const bad = await upload(Buffer.from("%PDF-1.4 broken %%EOF"));
    const refused = await call("/api/print", json({ uploadId: bad, printerId: printers[0].id, options: { staple: true } }));
    ok(refused.status === 400 && /staple space/.test((await refused.json()).error), "a file that can't be changed is refused with the reason");
    ok((await call("/api/uploads/" + bad)).status === 200, "and it is still there to print without the space");

    const id = await upload(await make(3));
    await call("/api/print", json({ uploadId: id, printerId: printers[0].id, options: { staple: true }, keepHeld: "true" }));
    const job = await sent;
    ok(job.options.staple === true, "the job says it has the space");
    const file = await call(new URL(job.fileUrl, base).pathname, { headers: { authorization: "Bearer " + token } });
    ok((await gaps(Buffer.from(await file.arrayBuffer())))[0] === FRONT, "the printer computer gets the changed file");
    ok((await gaps(Buffer.from(await (await call("/api/uploads/" + id + "/file")).arrayBuffer())))[0] === null, "the held file stays as it was");
    const once = await upload(await make(2));
    await call("/api/print", json({ uploadId: once, printerId: printers[0].id, options: { staple: true } }));
    ok((await call("/api/uploads/" + once)).status === 404, "printed with the space and not kept: no longer held");
    const sent2 = new Promise((resolve) => ws.once("message", (raw) => { const m = JSON.parse(raw); if (m.type === "job") resolve(m); }));
    await call("/api/print", json({ uploadId: await upload(await make(2)), printerId: printers[0].id, options: { margin: true } }));
    const job2 = await sent2;
    const file2 = await call(new URL(job2.fileUrl, base).pathname, { headers: { authorization: "Bearer " + token } });
    ok(job2.options.margin === true && (await gaps(Buffer.from(await file2.arrayBuffer())))[0] === "wide gap - gap", "the margin alone reaches the printer computer");
    console.log("All " + n + " checks passed.");
  } finally {
    if (ws) ws.close();
    server.kill();
    server.on("exit", () => fs.rmSync(home, { recursive: true, force: true }));
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
