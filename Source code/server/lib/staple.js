// The staple space and the left margin: shrink pages away from the corner where
// the sheets get stapled or clipped, and from the edge they are punched or bound
// along. Done on the PDF itself, as neither SumatraPDF nor lp can move a page on
// Windows and Mac alike. (server/public/app.js draws the same.)

const SPACE = 34; // points, 12 mm: the staple corner
const MARGIN = 57; // points, 2 cm: the strip down the left side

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

// gap: { left, top }, the space wanted on the front of a sheet, as the page is shown.
function shrink(pdfLib, doc, page, back, longEdge, gap) {
  const { PDFArray, PDFDict, PDFName, pushGraphicsState, popGraphicsState,
    concatTransformationMatrix, rectangle, clip, endPath } = pdfLib;
  // What is shown is the crop box, but never more than the paper itself.
  const crop = corners(page.getCropBox()), media = corners(page.getMediaBox());
  const x = Math.max(crop[0], media[0]), y = Math.max(crop[1], media[1]);
  const width = Math.min(crop[2], media[2]) - x, height = Math.min(crop[3], media[3]) - y;
  const turn = ((page.getRotation().angle % 360) + 360) % 360 / 90;
  const w = turn % 2 ? height : width, h = turn % 2 ? width : height; // as shown
  const k = Math.max(Math.min((w - gap.left) / w, (h - gap.top) / h), 0.5); // never mirrored on a tiny label

  // Where the page goes, as shown: against the right edge, and the bottom when the top
  // is kept clear (or else halfway). sx, sy: the space left of it and above it.
  const fx = w * (1 - k), fy = h * (1 - k);
  let sx = fx, sy = gap.top ? fy : fy / 2;
  // The back of a sheet: the same corner and edge of the paper, which is now on the
  // right (turned over a side edge) or at the bottom (turned over the top edge).
  if (back && longEdge === (h >= w)) sx = fx - sx;
  else if (back) sy = fy - sy;
  // The same, in the page's own (stored) direction: the space left of it and below it.
  const [dx, dy] = [[sx, fy - sy], [sy, sx], [fx - sx, sy], [fy - sy, fx - sx]][turn];
  const tx = x + dx - k * x, ty = y + dy - k * y;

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
// staple, margin: which space to leave.
async function addStapleSpace(bytes, { pageRanges, sides, backPages, staple, margin }) {
  if (!staple && !margin) return null;
  const gap = { left: margin ? MARGIN : SPACE, top: staple ? SPACE : 0 };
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
  for (const [n, back] of backs) shrink(pdfLib, doc, pages[n - 1], back, sides !== "two-sided-short-edge", gap);
  return Buffer.from(await doc.save());
}

module.exports = { addStapleSpace, SPACE, MARGIN };
