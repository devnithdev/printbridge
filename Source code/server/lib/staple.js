// The staple space: shrinks pages away from the corner where the sheets get
// stapled or clipped. Done on the PDF itself, as neither SumatraPDF nor lp can
// move a page on Windows and Mac alike. (server/public/app.js draws the same.)

const SPACE = 34; // points, 12 mm
const TOP_LEFT = 0, BOTTOM_LEFT = 1, TOP_RIGHT = 3; // corners, anticlockwise from the top left

// "1,3,5-7" (or "" for every page) as page numbers, in printing order.
function pageNumbers(ranges, count) {
  const out = [];
  for (const part of String(ranges || "1-" + count).split(",")) {
    const [from, to] = part.split("-").map(Number);
    for (let n = Math.max(from, 1); n <= Math.min(to || from, count); n++) out.push(n);
  }
  return out;
}

// A box as [left, bottom, right, top], whichever corners the file gave.
const corners = (b) => [Math.min(b.x, b.x + b.width), Math.min(b.y, b.y + b.height), Math.max(b.x, b.x + b.width), Math.max(b.y, b.y + b.height)];

function shrink(pdfLib, doc, page, back, longEdge) {
  const { PDFArray, PDFDict, PDFName, pushGraphicsState, popGraphicsState,
    concatTransformationMatrix, rectangle, clip, endPath } = pdfLib;
  // What is shown is the crop box, but never more than the paper itself.
  const crop = corners(page.getCropBox()), media = corners(page.getMediaBox());
  const x = Math.max(crop[0], media[0]), y = Math.max(crop[1], media[1]);
  const width = Math.min(crop[2], media[2]) - x, height = Math.min(crop[3], media[3]) - y;
  const turn = ((page.getRotation().angle % 360) + 360) % 360 / 90;
  const w = turn % 2 ? height : width, h = turn % 2 ? width : height; // as shown
  const k = Math.max(1 - SPACE / Math.min(w, h), 0.5); // never mirrored on a tiny label

  // The back of the sheet has the staple in another corner.
  let clear = TOP_LEFT;
  if (back) clear = longEdge === (h >= w) ? TOP_RIGHT : BOTTOM_LEFT;
  // The opposite corner stays where it is.
  const [ax, ay] = [[x, y + height], [x, y], [x + width, y], [x + width, y + height]][(clear + 2 + turn) % 4];
  const tx = ax * (1 - k), ty = ay * (1 - k);

  const context = doc.context;
  // Read and replaced, never changed in place: some files share one list between pages, which
  // would shrink them twice. (The second q/Q keeps a stray "Q" in the page from undoing this.)
  const own = page.node.get(PDFName.of("Contents"));
  const contents = context.lookup(own);
  if (contents) {
    page.node.set(PDFName.of("Contents"), context.obj([
      context.register(context.contentStream([pushGraphicsState(), concatTransformationMatrix(k, 0, 0, k, tx, ty),
        rectangle(x, y, width, height), clip(), endPath(), pushGraphicsState()])),
      ...(contents instanceof PDFArray ? contents.asArray() : [own]),
      context.register(context.contentStream([popGraphicsState(), popGraphicsState()])),
    ]));
  }

  // Filled-in fields, stamps and comments sit outside the page content.
  const notes = page.node.Annots();
  if (!notes) return;
  page.node.set(PDFName.of("Annots"), context.obj(notes.asArray().map((ref) => {
    const note = context.lookup(ref);
    const rect = note instanceof PDFDict && note.lookup(PDFName.of("Rect"));
    if (!(rect instanceof PDFArray) || rect.size() !== 4) return ref;
    const moved = note.clone(context);
    moved.set(PDFName.of("Rect"), context.obj([0, 1, 2, 3].map((j) => rect.lookup(j).asNumber() * k + (j % 2 ? ty : tx))));
    return context.register(moved);
  })));
}

// The new PDF, or null when the job is one sheet (nothing to staple).
// backPages: both sides by hand, where pageRanges are the fronts only.
// Throws for a PDF that can't be changed (locked with a password, or damaged).
async function addStapleSpace(bytes, { pageRanges, sides, backPages }) {
  // Loaded only here: if it were ever missing from a build, the rest of the website still starts.
  const pdfLib = require("pdf-lib");
  // A damaged part would be left out silently and print blank: refuse instead.
  const doc = await pdfLib.PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
  const pages = doc.getPages();
  const printed = pageNumbers(pageRanges, pages.length);
  const two = !!sides && sides !== "one-sided";
  const sheets = backPages || !two ? printed.length : Math.ceil(printed.length / 2);
  if (sheets < 2) return null;

  const backs = new Map(); // page number -> is it on the back of a sheet
  printed.forEach((n, i) => { if (!backs.has(n)) backs.set(n, two && i % 2 === 1); });
  if (backPages) for (const n of pageNumbers(backPages, pages.length)) backs.set(n, true);
  for (const [n, back] of backs) shrink(pdfLib, doc, pages[n - 1], back, sides !== "two-sided-short-edge");
  return Buffer.from(await doc.save());
}

module.exports = { addStapleSpace, SPACE };
