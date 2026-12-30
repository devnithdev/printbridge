// The print page. No accounts, no sign-in: open it and print.

let printers = [];
let pendingFiles = [];      // files on the "Print this?" screen
let afterWelcome = null;    // what to do once a first-time visitor gives a name
let chosenPrinterId = null;
let maxUploadMb = 50;

const NAME_KEY = "printer-assist-name";
// The office's IT person, remembered here too: they are needed most when the
// main computer can't be reached.
const IT_KEY = "printbridge-it-contact";
let itContact = null;
let siteVersion = "";

const $ = (id) => document.getElementById(id);

async function api(url, options) {
  const response = await fetch(url, options);
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (err) { data = { error: text }; }
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

// Gives up on a request after `ms`: with the Wi-Fi gone, a browser can wait for minutes.
function timeLimit(ms) {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

function myName() {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch (err) {
    return ""; // private mode, or storage blocked
  }
}

function setMyName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch (err) {
    /* they'll just be asked again next time - not worth failing over */
  }
  $("nameChip").textContent = name || "Set your name";
}

// One timer for every message: a newer message is never cleared by an older one's timer.
let pageMessageTimer = null;
function setPageMessage(text, kind) {
  const box = $("pageMessage");
  clearTimeout(pageMessageTimer);
  if (!text) {
    box.hidden = true;
    box.textContent = "";
    return;
  }
  box.hidden = false;
  box.className = "page-message" + (kind ? " " + kind : "");
  box.textContent = text;
}

// A message with a link in it (built from parts, never from raw text).
function setPageMessageLink(text, kind, href, linkText) {
  setPageMessage(text, kind);
  const box = $("pageMessage");
  box.appendChild(document.createTextNode(" "));
  const a = document.createElement("a");
  a.className = "msg-link";
  a.href = href;
  a.textContent = linkText;
  box.appendChild(a);
}

// --- "Refresh address" ------------------------------------------------------
//
// If the main computer was given a new network address (after a power cut or a
// router restart), a page opened at the old address shows an error, for
// example 404 (another device now has that address) or "can't connect".
// This button looks for the main computer again:
//   1. Asks the website this page came from for its current addresses (works
//      whenever the page's own address still reaches the main computer, and
//      it makes the main computer re-announce itself to the other computers).
//   2. If that fails, tries the addresses this device remembers, including the
//      computer's name (like http://office-pc.local:3000), which does not change
//      when the number does, and offers a link to the first that answers.

const KNOWN_KEY = "printbridge-known-addresses";

// Is this page open on the main computer itself (http://localhost:3000)?
function isLocalPage() {
  return /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(window.location.hostname);
}

function knownAddresses() {
  try {
    const known = JSON.parse(localStorage.getItem(KNOWN_KEY) || "{}");
    return { id: known.id || "", urls: Array.isArray(known.urls) ? known.urls : [], standby: String(known.standby || "") };
  } catch (err) {
    return { id: "", urls: [], standby: "" };
  }
}

function rememberAddresses(info) {
  const urls = [];
  const add = (u) => { if (u && !urls.includes(u)) urls.push(u); };
  add(info.hostnameUrl);
  if (!isLocalPage()) add(window.location.origin); // "localhost" means nothing to another device
  if (info.standby) add(info.standby.url); // where it is after a takeover
  for (const a of info.addresses || []) add(a);
  try {
    localStorage.setItem(KNOWN_KEY, JSON.stringify({ id: info.id || "", urls: urls.slice(0, 8), standby: (info.standby && info.standby.name) || "" }));
  } catch (err) {
    /* private mode: the button still works, it just remembers nothing */
  }
}

// Is this one of the remembered addresses, and does the printing website
// answer there? Resolves to the address, or null.
async function answersAt(url, wantedId) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(url + "/api/office-printing", { signal: controller.signal, cache: "no-store" });
    if (!response.ok) return null;
    const about = await response.json();
    if (!about || about.app !== "office-printing") return null;
    if (wantedId && about.id && about.id !== wantedId) return null;
    return url;
  } catch (err) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

let refreshingAddress = false;

async function refreshAddress() {
  if (refreshingAddress) return;
  refreshingAddress = true;
  const button = $("refreshAddrBtn");
  button.disabled = true;
  button.classList.add("spinning");
  setPageMessage("Looking for the main computer's address...", "warn");

  try {
    let info = null;
    try {
      info = await api("/api/refresh-address", { method: "POST" });
    } catch (err) {
      info = null; // this page's address doesn't reach the printing website any more
    }

    if (info && info.ok) {
      rememberAddresses(info);
      const here = window.location.origin;
      const current = info.addresses || [];
      if (isLocalPage()) {
        // On the main computer itself: show the address everyone else should use.
        setPageMessage(
          info.best
            ? "Refreshed. Other devices reach this computer at " + info.best + " (print a new sign for the wall if it changed)."
            : "Refreshed, but this computer isn't connected to a network right now. Connect it to the office Wi-Fi or network, then press Refresh address again.",
          info.best ? "ok" : "warn"
        );
        loadPrinters(true).catch(() => {});
        loadQueue().catch(() => {});
      } else if (current.length && !current.includes(here) && info.hostnameUrl !== here) {
        // It answered, but the number it has now is not the one in this browser's address bar.
        setPageMessageLink(
          "The main computer's address is now " + (info.best || current[0]) + ".",
          "ok", (info.best || current[0]) + "/", "Open the new address"
        );
      } else {
        setPageMessage("Connected. The main computer's address is " + (info.best || here) + ".", "ok");
        loadPrinters(true).catch(() => {});
        loadQueue().catch(() => {});
        // A page that had lost its live connection (the usual 404) starts fresh.
        if (liveUpdatesBroken) setTimeout(() => window.location.reload(), 1200);
      }
      return;
    }

    // Not reachable from here: try what this device remembers.
    const known = knownAddresses();
    const tried = known.urls.filter((u) => u !== window.location.origin && !/\/\/(localhost|127\.)/.test(u));
    const answers = await Promise.all(tried.map((u) => answersAt(u, known.id)));
    const found = answers.find((u) => u);
    if (found) {
      setPageMessageLink("The main computer answers at a different address.", "ok", found + "/", "Open " + found);
    } else {
      setPageMessage(
        "Couldn't find the main computer from this address. Make sure it is switched on and " +
        "on the same Wi-Fi or network. On the main computer, open PrintBridge and press " +
        "\"Refresh address\" there to see its current address (it is also on the sign for the wall).",
        "error"
      );
      offerIt();
    }
  } finally {
    refreshingAddress = false;
    button.disabled = false;
    button.classList.remove("spinning");
  }
}

// --- start ----------------------------------------------------------------

(async function start() {
  // Wire everything up first, so the page still works if a request fails.
  setupDropzone();
  setupPrintModal();
  setupNameModal();
  setupHelpModal();
  setupEscapeToClose();
  $("refreshAddrBtn").addEventListener("click", refreshAddress);

  $("nameChip").textContent = myName() || "Set your name";

  try { itContact = ItContact.clean(JSON.parse(localStorage.getItem(IT_KEY))); } catch (err) { itContact = null; }

  try {
    const hello = await api("/api/hello");
    siteVersion = hello.version || "";
    setItContact(hello.itContact);
    printers = hello.printers || [];
    renderPrinterProblems();
    maxUploadMb = hello.maxUploadMb || 50;
    // Not over a screen someone is using (a printout from Excel opens the Print screen): next visit then.
    if (hello.version) setTimeout(() => { if (!document.querySelector(".modal-overlay:not([hidden]):not(#welcomeModal)")) showWhatsNew(hello.version); }, 600);
    for (const alert of hello.openHelp || []) showAlertBanner(alert, true);
  } catch (err) {
    setPageMessage(
      "Could not reach the printing website. It may have been closed on the computer running it, " +
      "or the main computer may have a new address. Press \"Refresh address\" (top of the page) to look for it.",
      "error"
    );
    offerIt();
  }
  // Remember where the main computer is, for the "Refresh address" button on a day this address stops working.
  api("/api/where").then(rememberAddressesFromWhere).catch(() => {});

  await loadQueue().catch(() => {});
  listenForLiveUpdates();
  loadBucket();
  setInterval(loadBucket, 60000);

  // A printout from another program on a computer ("PrintBridge"
  // printer) opens the page with ?upload=<id>. Take it out of the address
  // so reloading the page doesn't open it again.
  const params = new URLSearchParams(window.location.search);
  const incoming = params.get("upload");
  const toTurn = params.get("flip"); // "turn the paper over", opened on the printer's computer
  if (incoming || toTurn) {
    try { history.replaceState(null, "", window.location.pathname); } catch (err) { /* old browser */ }
  }
  if (toTurn) openFlip(toTurn);

  // First time on this device: ask what to call them.
  if (!myName()) {
    afterWelcome = incoming ? () => openPrintModalWithUpload(incoming) : null;
    $("welcomeModal").hidden = false;
    setTimeout(() => $("welcomeName").focus(), 100);
  } else if (incoming) {
    openPrintModalWithUpload(incoming);
  }

  setInterval(() => { loadPrinters().catch(() => {}); }, 15000);
})();

// --- the drop zone --------------------------------------------------------

function setupDropzone() {
  const zone = $("dropzone");
  const input = $("fileInput");

  zone.addEventListener("click", () => input.click());
  zone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });

  // Dropping anywhere on the page works, not just on the box - people aim
  // roughly, and a file dropped elsewhere would otherwise open in the
  // browser and lose their work.
  ["dragenter", "dragover"].forEach((name) => {
    document.addEventListener(name, (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      zone.classList.add("dragging");
    });
  });

  document.addEventListener("dragleave", (event) => {
    if (event.relatedTarget === null) zone.classList.remove("dragging");
  });

  document.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    zone.classList.remove("dragging");
    const files = Array.from(event.dataTransfer.files || []);
    if (files.length) openPrintModalWith(files);
  });

  input.addEventListener("change", () => {
    const files = Array.from(input.files || []);
    if (files.length) openPrintModalWith(files);
    input.value = "";
  });
}

function hasFiles(event) {
  const dt = event.dataTransfer;
  if (!dt) return false;
  if (dt.types && Array.prototype.indexOf.call(dt.types, "Files") !== -1) return true;
  return !!(dt.files && dt.files.length);
}

// --- the "Print this?" screen ------------------------------------------------
//
// Each file is uploaded as soon as it is chosen. The website turns Word,
// Excel and other files into a PDF, and the page shows that PDF, so the
// preview is exactly what will print. Nothing prints until Print is pressed.
// A printout sent to the "PrintBridge" printer from Excel, Word or any
// other program arrives the same way, already uploaded (see ?upload= below).

const PAPER_MM = {
  a3: [297, 420], a4: [210, 297], a5: [148, 210], a6: [105, 148],
  letter: [215.9, 279.4], legal: [215.9, 355.6], tabloid: [279.4, 431.8],
  executive: [184.2, 266.7], statement: [139.7, 215.9],
};
const MAX_THUMBS = 60;          // pages previewed; more can still be printed
let activeIndex = 0;
let viewPage = 0;               // page shown large (1-based), 0 = closed
let uploadCounter = 0;

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
}

function openPrintModalWith(files) {
  if (countdown || sending) { setPageMessage("Wait for the current print to be sent first, then choose the file again.", "warn"); return; }
  const tooBig = files.filter((f) => f.size > maxUploadMb * 1024 * 1024);
  const fitting = files.filter((f) => f.size <= maxUploadMb * 1024 * 1024);

  if (!fitting.length) {
    setPageMessage(
      (files.length > 1 ? "Those files are each bigger than " : "That file is bigger than ") +
        maxUploadMb + " MB, which is the limit here.",
      "error"
    );
    return;
  }

  discardPending();
  pendingFiles = fitting.map((file) => newEntry({ name: file.name, size: file.size, file }));
  previewWorker(); // start now, so it is ready by the time the file has been sent
  showPrintModal(tooBig.length ? tooBig.length + " file(s) were too big and have been left out." : "");
  for (const entry of pendingFiles) uploadSoon(entry);
}

// A printout from another program, already on the website.
async function openPrintModalWithUpload(id) {
  let info;
  try {
    info = await api("/api/uploads/" + encodeURIComponent(id));
  } catch (err) {
    setPageMessage(err.message, "error");
    return;
  }
  openHeldFiles([info], false);
}

// Files already on the website: a printout from another program, or the bucket.
function openHeldFiles(list, inBucket) {
  if (countdown || sending) { setPageMessage("Wait for the current print to be sent first.", "warn"); return; }
  discardPending();
  pendingFiles = list.map((info) => {
    const entry = newEntry({ name: info.fileName, size: info.size, file: null });
    entry.uploadId = info.id;
    entry.fileUrl = info.fileUrl;
    entry.status = "ready";
    entry.fromPrinter = info.source === "printer";
    entry.inBucket = inBucket;
    return entry;
  });
  showPrintModal("");
  for (const entry of pendingFiles) loadPreview(entry);
}

function defaultEntryOptions() {
  return {
    copies: 1,
    paper: null,
    color: "monochrome",
    sides: "one-sided",
    orientation: "auto",
    scaling: "fit",
    staple: false,
    margin: false,
  };
}

function entryLayout(entry) {
  return (entry && entry.options) || defaultEntryOptions();
}

function newEntry(fields) {
  return Object.assign({
    key: ++uploadCounter,
    status: "uploading",   // uploading | preparing | ready | error
    progress: 0,
    error: "",
    uploadId: null,
    fileUrl: null,
    pdf: null,
    pageCount: 0,
    pageSizes: [],         // [width, height] in points, as the page is shown
    chosen: new Set(),     // empty = every page
    printerIds: new Set(), // the printer this file goes to
    customPrinters: false, // user chose a printer for this file specifically
    own: false,            // several files: this one has its own settings
    tryOtherPrinter: "false",
    options: defaultEntryOptions(),
    pictures: new Map(),   // "page@width" -> address of the rendered picture
    previewError: "",
  }, fields);
}

// With several files, whatever is highlighted in the list is what the settings are for:
// the "All files" line (kept here, and copied to every file with none of its own) or one file.
let shared = newEntry({});
let ownScope = false; // one file is highlighted, not the "All files" line

function settingsEntry() {
  return pendingFiles.length > 1 && !ownScope ? shared : activeEntry();
}

function copyShared(entry) {
  entry.own = false;
  entry.customPrinters = false;
  entry.printerIds = new Set(shared.printerIds);
  entry.options = Object.assign({}, shared.options);
  entry.tryOtherPrinter = shared.tryOtherPrinter;
}

function applyShared() {
  for (const e of pendingFiles) {
    if (!e.own) copyShared(e);
    else if (!e.customPrinters) { // its own copies, say, but no printer of its own
      e.printerIds = new Set(shared.printerIds);
      clampEntryOptions(e);
    }
  }
}

// How a file differs from the shared settings, in a few words ("" when it doesn't).
function ownText(entry) {
  const a = entry.options, b = shared.options, words = [];
  const mine = printersFor(entry)[0], theirs = printersFor(shared)[0];
  if (mine && mine !== theirs) words.push(mine.label || mine.name);
  if (a.copies !== b.copies) words.push(a.copies + (a.copies === 1 ? " copy" : " copies"));
  if (a.sides !== b.sides) words.push(a.sides === "one-sided" ? "one side" : "both sides");
  if (a.color !== b.color) words.push(a.color === "color" ? "colour" : "black & white");
  if (a.paper && b.paper && a.paper !== b.paper) words.push(a.paper);
  if (a.orientation !== b.orientation) words.push(a.orientation === "auto" ? "automatic orientation" : a.orientation);
  if (a.scaling !== b.scaling) words.push(a.scaling === "actual" ? "actual size" : "fit to page");
  if (a.staple !== b.staple) words.push(a.staple ? "staple space" : "no staple space");
  if (a.margin !== b.margin) words.push(a.margin ? "2 cm left space" : "no left space");
  if (entry.tryOtherPrinter !== shared.tryOtherPrinter) words.push(entry.tryOtherPrinter === "false" ? "no backup printer" : "backup printer");
  return words.join(", ");
}

// Leaving a file's own settings: one left the same as the rest goes on following them.
function leaveOwnScope() {
  const entry = activeEntry();
  if (ownScope && entry && entry.own && !ownText(entry) && printersFor(entry)[0] === printersFor(shared)[0]) copyShared(entry);
  ownScope = false;
}

// Highlights one file, or the "All files" line (null).
function selectFile(entry) {
  leaveOwnScope();
  if (entry) {
    activeIndex = pendingFiles.indexOf(entry);
    entry.own = true;
    ownScope = true;
  }
  renderPrinterChoices();
  const name = $("fileList").querySelector(".active .fname-btn");
  if (name) name.focus({ preventScroll: true });
}

function sameAsOthers() {
  const entry = activeEntry();
  copyShared(entry);
  entry.chosen.clear();
  entry.rangesBad = false;
  $("printMessage").textContent = "";
  selectFile(entry);
}

// All the files are being shown, or this one is.
function inPreview(entry) {
  return (pendingFiles.length > 1 && !ownScope) || activeEntry() === entry;
}

// After a setting changed: pass it on, and keep the tags on the left in step.
function settingsChanged(entry) {
  if (entry === shared) applyShared();
  renderFileList();
  renderMoreSummary();
}

// The printer this device printed on last is already chosen next time, but only while
// it is on and working: a print must not wait unseen at one that is off.
const PRINTER_KEY = "printbridge-last-printer";
let lastPrinterId = null; // for a browser that blocks saving

function rememberPrinter(jobs) {
  const all = jobs.find((j) => j.printer.id === chosenPrinterId); // one file's own printer isn't the one for next time
  lastPrinterId = (all || jobs[jobs.length - 1]).printer.id;
  try { localStorage.setItem(PRINTER_KEY, lastPrinterId); } catch (err) { /* only until the page is closed, then */ }
}

function rememberedPrinter() {
  let id = lastPrinterId;
  try { id = localStorage.getItem(PRINTER_KEY) || id; } catch (err) { /* blocked */ }
  return printers.some((p) => p.id === id && p.online && !p.broken) ? id : null;
}

let modalEpoch = 0;

async function showPrintModal(message) {
  const epoch = modalEpoch;
  activeIndex = 0;
  shared = newEntry({});
  ownScope = false;
  $("moreSettings").open = false;
  $("printMessage").className = "modal-message" + (message ? " warn" : "");
  $("printMessage").textContent = message || "";
  if (!printers.length) {
    try { await loadPrinters(true); } catch (err) { /* shown below as "no printers" */ }
  }
  if (epoch !== modalEpoch) return;
  chosenPrinterId = rememberedPrinter();
  syncDefaultPrinters();
  renderPrinterChoices();
  $("printModal").hidden = false;
}

// While a print is being sent, closing would delete the files still to go.
let sending = false;

function closePrintModal() {
  if (sending) return;
  closePageView();
  $("printModal").hidden = true;
  discardPending();
}

function discardEntry(entry) {
  if (!entry) return;
  entry.cancelled = true;
  if (entry.xhr) { try { entry.xhr.abort(); } catch (err) { /* already done */ } }
  if (entry.pdf) { try { entry.pdf.destroy(); } catch (err) { /* already gone */ } }
  for (const picture of entry.pictures.values()) URL.revokeObjectURL(picture);
  if (entry.uploadId && !entry.printed && !entry.inBucket) {
    fetch("/api/uploads/" + encodeURIComponent(entry.uploadId), { method: "DELETE" }).catch(() => {});
  }
}

// Anything uploaded but not printed is thrown away on the website too.
function discardPending() {
  modalEpoch++;
  for (const entry of pendingFiles) discardEntry(entry);
  pendingFiles = [];
}

// A dropped Wi-Fi connection can leave a request waiting forever with no error,
// so give up on one that goes quiet and send the file again. PDFs need no work
// on the website; other files can take up to 2 minutes to convert (convert.js).
const UPLOAD_TRIES = 3;
const QUIET_MS_PDF = 20000;
const QUIET_MS_OTHER = 150000;

// Browsers only run about five requests at once (the live queue uses one), so
// a dozen files at once would have the last ones wait and then be given up on.
// Three go up at a time; the rest wait their turn before their timers start.
const UPLOADS_AT_ONCE = 3;
let uploadsRunning = 0;
const uploadWaiting = [];
function uploadSoon(entry) {
  uploadWaiting.push(entry);
  pumpUploads();
}
function pumpUploads() {
  while (uploadsRunning < UPLOADS_AT_ONCE && uploadWaiting.length) {
    const next = uploadWaiting.shift();
    if (next.cancelled) continue;
    uploadsRunning++;
    next.slot = true;
    uploadEntry(next);
  }
}

function entryStatusText(entry) {
  if (entry.status === "uploading") return "Sending " + entry.progress + "%";
  if (entry.status === "preparing") return "Getting it ready...";
  if (entry.status === "error") return "Can't print";
  if (entry.pageCount) return entry.pageCount + (entry.pageCount === 1 ? " page" : " pages");
  return typeof formatSize === "function" ? formatSize(entry.size) : "";
}

function uploadEntry(entry) {
  const form = new FormData();
  form.append("file", entry.file);
  const xhr = new XMLHttpRequest();
  entry.xhr = xhr;
  entry.tries = (entry.tries || 0) + 1;
  const quietMs = /\.pdf$/i.test(entry.name) ? QUIET_MS_PDF : QUIET_MS_OTHER;
  let quietTimer;
  let retrying = false;
  let timedOut = false;
  const failed = (message) => {
    entry.xhr = null;
    if (entry.cancelled) return;
    if (entry.tries < UPLOAD_TRIES) {
      // An earlier try that did arrive is never printed, and is deleted after an hour (held.js).
      retrying = true;
      entry.status = "uploading";
      entry.progress = 0;
      renderPrintModal();
      uploadEntry(entry);
      return;
    }
    entry.status = "error";
    entry.error = message;
    renderPrintModal();
  };
  // Once uploaded, the file waits its turn to be converted (one at a time),
  // so allow one conversion's time for each file still being prepared.
  const watchForQuiet = () => {
    clearTimeout(quietTimer);
    const waiting = entry.progress >= 100 ? pendingFiles.filter((e) => e.status === "preparing").length : 0;
    quietTimer = setTimeout(() => {
      timedOut = true;
      if (entry.tries < UPLOAD_TRIES && !entry.cancelled) retrying = true;
      xhr.abort();
      failed("The connection to the printing website stopped. Check the Wi-Fi and try again.");
    }, quietMs * Math.max(1, waiting));
  };
  xhr.open("POST", "/api/uploads");
  xhr.upload.onprogress = (event) => {
    const wasStatus = entry.status;
    if (event.lengthComputable) {
      entry.progress = Math.round((event.loaded / event.total) * 100);
      if (entry.progress >= 100) entry.status = "preparing";
    }
    watchForQuiet();
    if (!event.lengthComputable) return;
    if (entry.sizeEl) {
      entry.sizeEl.textContent = entryStatusText(entry);
      if (entry.status !== wasStatus && inPreview(entry)) renderPreview();
    } else {
      renderFileList();
      if (entry.status !== wasStatus && inPreview(entry)) renderPreview();
    }
  };
  xhr.onloadend = () => {
    clearTimeout(quietTimer);
    if (retrying) return; // this attempt handed its slot to the retry
    if (entry.slot) { entry.slot = false; uploadsRunning = Math.max(0, uploadsRunning - 1); pumpUploads(); }
  };
  xhr.onload = () => {
    entry.xhr = null;
    let data = {};
    try { data = JSON.parse(xhr.responseText || "{}"); } catch (err) { data = {}; }
    if (entry.cancelled) {
      // Closed before it was ready: throw it away on the website too.
      if (data.upload) fetch("/api/uploads/" + encodeURIComponent(data.upload.id), { method: "DELETE" }).catch(() => {});
      return;
    }
    if (xhr.status >= 200 && xhr.status < 300 && data.upload) {
      entry.uploadId = data.upload.id;
      entry.fileUrl = data.upload.fileUrl;
      entry.status = "ready";
      loadPreview(entry);
    } else {
      entry.status = "error";
      entry.error = data.error || "It couldn't be prepared for printing.";
    }
    renderPrintModal();
  };
  xhr.onabort = () => {
    if (!timedOut) failed("Sending this file was stopped. Try again.");
  };
  xhr.onerror = () => failed("It didn't reach the printing website. Check the Wi-Fi and try again.");
  watchForQuiet();
  xhr.send(form);
}

// Starting pdf.js takes old phones seconds, so one worker is kept for every file.
let sharedPreviewWorker = null;
function previewWorker() {
  if (!sharedPreviewWorker && window.pdfjsLib) sharedPreviewWorker = new window.pdfjsLib.PDFWorker();
  return sharedPreviewWorker;
}

async function loadPreview(entry) {
  if (!window.pdfjsLib) {
    entry.previewError = "A preview can't be shown on this device, but it will still print.";
    renderPrintModal();
    return;
  }
  try {
    const pdf = await window.pdfjsLib.getDocument({
      url: entry.fileUrl,
      worker: previewWorker(),
      isEvalSupported: false, // never run code found inside a PDF
      standardFontDataUrl: "/vendor/pdfjs/standard_fonts/",
    }).promise;
    if (entry.cancelled) { pdf.destroy(); return; }
    entry.pdf = pdf;
    entry.pageCount = pdf.numPages;
    entry.pageSizes[1] = await pageSize(pdf, 1);
  } catch (err) {
    if (err && (err.name === "MissingPDFException" || err.status === 404)) {
      // Gone from the website (it restarted, or an hour passed): it can't be printed.
      entry.status = "error";
      entry.error = "That file has expired. Choose it again.";
      if (entry.inBucket) loadBucket();
    } else {
      entry.previewError = "The preview couldn't be shown, but the file can still be printed.";
    }
  }
  renderPrintModal();
  if (entry.pdf) loadOtherPageSizes(entry);
}

async function pageSize(pdf, n) {
  const view = (await pdf.getPage(n)).getViewport({ scale: 1 });
  return [view.width, view.height];
}

// The preview shows straight away assuming every page is the size of page 1;
// only a file with mixed sizes needs drawing again once the real sizes are in.
async function loadOtherPageSizes(entry) {
  const [w, h] = entry.pageSizes[1];
  let mixed = false;
  try {
    for (let n = 2; n <= Math.min(entry.pageCount, MAX_THUMBS); n++) {
      const size = await pageSize(entry.pdf, n);
      entry.pageSizes[n] = size;
      if (size[0] !== w || size[1] !== h) mixed = true;
    }
  } catch (err) {
    return; // closed, or a damaged page: its thumbnail keeps the size of page 1
  }
  if (mixed && activeEntry() === entry) renderPreview();
}

function renderPrintModal() {
  const count = pendingFiles.length;
  $("printModalTitle").textContent = count > 1 ? "Print these " + count + " files?" : "Print this?";
  renderFileList();
  renderPreview();
  renderRangesField();
  updatePrintButton();
}

function renderFileList() {
  $("printModalTitle").textContent = pendingFiles.length > 1 ? "Print these " + pendingFiles.length + " files?" : "Print this?";
  const box = $("fileList");
  const scrolled = box.scrollTop;
  box.innerHTML = "";
  const many = pendingFiles.length > 1;
  box.classList.toggle("long", pendingFiles.length > 6);

  if (many) {
    const row = document.createElement("div");
    row.className = "file-chip all-files" + (ownScope ? "" : " active");
    row.innerHTML = '<div class="file-what"><button type="button" class="fname fname-btn" aria-pressed="' + !ownScope + '">All ' + pendingFiles.length +
      ' files</button><span class="file-hint">Click one file below to change only that file</span></div>';
    row.onclick = () => selectFile(null);
    box.appendChild(row);
  }

  pendingFiles.forEach((entry, index) => {
    const active = many && ownScope && index === activeIndex;
    const row = document.createElement("div");
    row.className = "file-chip" + (active ? " active" : "") +
      (entry.status === "error" ? " failed" : "");
    if (many) row.onclick = () => selectFile(entry); // a click anywhere on the row; the name is the keyboard way in

    const what = document.createElement("div");
    what.className = "file-what";
    const name = document.createElement(many ? "button" : "span");
    name.className = "fname" + (many ? " fname-btn" : "");
    name.textContent = entry.name;
    if (many) {
      name.type = "button";
      name.title = "See this file and change only its settings";
      name.setAttribute("aria-pressed", active ? "true" : "false");
    }
    what.appendChild(name);
    const pages = rangesText(entry.chosen);
    const differs = many ? [entry.own ? ownText(entry) : "", entry.rangesBad ? "check the pages" : pages ? (entry.chosen.size === 1 ? "page " : "pages ") + pages : ""].filter(Boolean).join(", ") : "";
    if (differs) {
      const tag = document.createElement("span");
      tag.className = "file-tag";
      tag.textContent = differs;
      what.appendChild(tag);
    }
    row.appendChild(what);

    const size = document.createElement("span");
    size.className = "fsize";
    size.textContent = entryStatusText(entry);
    entry.sizeEl = size;
    row.appendChild(size);

    if (many) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.innerHTML = "&times;";
      remove.title = "Leave this one out";
      remove.setAttribute("aria-label", "Leave out " + entry.name);
      remove.onclick = (event) => {
        event.stopPropagation();
        if (index === activeIndex) leaveOwnScope(); // back to "All files"
        const [gone] = pendingFiles.splice(index, 1);
        discardEntry(gone);
        if (!pendingFiles.length) { closePrintModal(); return; }
        if (index < activeIndex) activeIndex--;
        else activeIndex = Math.min(activeIndex, pendingFiles.length - 1);
        renderPrinterChoices();
      };
      row.appendChild(remove);
    }

    box.appendChild(row);
  });
  box.scrollTop = scrolled;
  renderSettingsScope();
}

// Several files and several printers: one list to choose from, for all files or for one.
function printerSelect(entry, usable) {
  const chosen = printersFor(entry)[0];
  const pairs = usable.map((p) => [p.id, (p.label || p.name) + (!p.online ? " - off right now, it will wait" : p.problem ? " - " + p.problem : "")]);
  if (!chosen) pairs.unshift(["", "Choose a printer..."]);
  const select = selectEl("optPrinter", pairs, chosen ? chosen.id : "");
  select.onchange = () => {
    if (!select.value) return;
    entry.printerIds = new Set([select.value]);
    if (entry === shared) chosenPrinterId = select.value;
    else entry.customPrinters = true;
    clampEntryOptions(entry);
    if (entry === shared) applyShared();
    renderPrinterChoices();
    $("optPrinter").focus();
  };
  return field("Printer", select);
}

function activeEntry() {
  return pendingFiles[activeIndex] || null;
}

function renderPreview() {
  const entry = activeEntry();
  const status = $("previewStatus");
  const thumbs = $("thumbs");
  const hint = $("previewHint");
  thumbs.innerHTML = "";
  hint.hidden = true;
  status.className = "preview-status";
  if (!entry) return;
  if (pendingFiles.length > 1 && !ownScope) {
    for (const e of pendingFiles.slice(0, MAX_THUMBS)) thumbs.appendChild(makeFileThumb(e));
    return;
  }

  if (entry.status === "uploading" || entry.status === "preparing") {
    status.innerHTML = '<span class="spinner" aria-hidden="true"></span>' +
      (entry.status === "uploading" ? "Sending the file..." : "Getting it ready to print. Word and Excel files take a few seconds...");
    return;
  }
  if (entry.status === "error") {
    status.className = "preview-status error";
    status.textContent = entry.error;
    return;
  }
  if (entry.previewError) {
    status.textContent = entry.previewError;
    return;
  }
  if (!entry.pdf) {
    status.innerHTML = '<span class="spinner" aria-hidden="true"></span>Making the preview...';
    return;
  }
  status.textContent = entry.fromPrinter ? "Sent from another program on a computer. Check it, then press Print." : "";

  const shown = Math.min(entry.pageCount, MAX_THUMBS);
  for (let n = 1; n <= shown; n++) thumbs.appendChild(makeThumb(entry, n));
  if (entry.pageCount > shown) {
    const more = document.createElement("div");
    more.className = "thumbs-more";
    more.textContent = "and " + (entry.pageCount - shown) + " more pages. Type page numbers in Pages to choose from those.";
    thumbs.appendChild(more);
  }
  hint.hidden = entry.pageCount < 2;
  hint.innerHTML = entry.chosen.size
    ? "Printing only the ticked pages. <button type=\"button\" class=\"linklike\" id=\"allPages\">Print all pages</button>"
    : "Tick pages to print just those. Tap a page to see it bigger.";
  const all = $("allPages");
  if (all) all.onclick = () => { entry.chosen.clear(); entry.rangesBad = false; renderPrintModal(); };
}

// The staple space and left margin on page n, the way the main computer cuts them
// (lib/staple.js): how much the page shrinks, and the space left of it and above it
// as fractions of the page. null: none.
function stapleShift(entry, n, pageW, pageH) {
  const opts = entryLayout(entry);
  if (!entry || (!opts.staple && !opts.margin)) return null;
  const pages = entry.chosen.size
    ? [...entry.chosen].sort((a, b) => a - b)
    : Array.from({ length: entry.pageCount }, (_, i) => i + 1);
  const i = pages.indexOf(n);
  const two = opts.sides !== "one-sided";
  if (i < 0 || pages.length <= (two ? 2 : 1)) return null; // not printed, or one sheet
  const back = two && i % 2 === 1;
  const left = opts.margin ? 57 : 34, top = opts.staple ? 34 : 0;
  const k = Math.max(Math.min((pageW - left) / pageW, (pageH - top) / pageH), 0.5);
  let sx = 1 - k, sy = top ? 1 - k : (1 - k) / 2;
  if (back && (opts.sides !== "two-sided-short-edge") === (pageH >= pageW)) sx = 0; // turned over a side edge
  else if (back) sy = 1 - k - sy;
  return { k, sx, sy };
}

// Where the page sits on the sheet of paper, as fractions of the paper, for
// the chosen paper size, orientation and scaling. Mirrors what the printer
// computer does (SumatraPDF / CUPS): "automatic" turns the paper to suit
// the page; "fit" leaves a small margin, as printers can't print to the edge.
function placeOnPaper(entry, pageW, pageH, n) {
  const opts = entryLayout(entry);
  const paperName = opts.paper || ($("optPaper") ? $("optPaper").value : "") || "A4";
  const mm = PAPER_MM[String(paperName).toLowerCase()] || PAPER_MM.a4;
  let paperW = (mm[0] * 72) / 25.4;
  let paperH = (mm[1] * 72) / 25.4;
  const landscape = opts.orientation === "landscape" || (opts.orientation === "auto" && pageW > pageH);
  if (landscape) { const t = paperW; paperW = paperH; paperH = t; }
  const margin = 12; // points, about 4 mm
  const scale = opts.scaling === "actual"
    ? 1
    : Math.min((paperW - 2 * margin) / pageW, (paperH - 2 * margin) / pageH);
  let w = pageW * scale;
  let h = pageH * scale;
  let x = (paperW - w) / 2;
  let y = (paperH - h) / 2;
  const shift = stapleShift(entry, n, pageW, pageH);
  if (shift) {
    x += w * shift.sx;
    y += h * shift.sy;
    w *= shift.k;
    h *= shift.k;
  }
  return {
    ratio: paperW / paperH,
    left: x / paperW,
    top: y / paperH,
    width: w / paperW,
    height: h / paperH,
    clipped: w > paperW + 1 || h > paperH + 1,
  };
}

// The sheet's shape. aspect-ratio where the browser has it (sizes
// correctly inside scrolling rows); a padding trick for older browsers.
const HAS_ASPECT = !!(window.CSS && CSS.supports && CSS.supports("aspect-ratio", "1 / 1"));
function setPaperShape(el, ratio) {
  if (HAS_ASPECT) {
    el.style.aspectRatio = String(ratio);
    el.style.height = "auto";
  } else {
    el.style.paddingTop = (100 / ratio) + "%";
  }
}

function makeThumb(entry, n) {
  const size = entry.pageSizes[n] || entry.pageSizes[1] || [595, 842];
  const place = placeOnPaper(entry, size[0], size[1], n);
  const chosen = entry.chosen.has(n);
  const dimmed = entry.chosen.size && !chosen;

  const card = document.createElement("div");
  card.className = "thumb" + (chosen ? " chosen" : "") + (dimmed ? " dimmed" : "");

  const paper = document.createElement("button");
  paper.type = "button";
  paper.className = "paper";
  setPaperShape(paper, place.ratio);
  paper.title = "See page " + n + " bigger";
  paper.onclick = () => openPageView(n);

  const holder = document.createElement("div");
  holder.className = "page-img";
  holder.style.left = place.left * 100 + "%";
  holder.style.top = place.top * 100 + "%";
  holder.style.width = place.width * 100 + "%";
  holder.style.height = place.height * 100 + "%";
  paper.appendChild(holder);
  drawWhenSeen(entry, n, holder);
  card.appendChild(paper);

  const tick = document.createElement("button");
  tick.type = "button";
  tick.className = "tick";
  tick.setAttribute("aria-pressed", chosen ? "true" : "false");
  tick.setAttribute("aria-label", (chosen ? "Leave out page " : "Choose page ") + n);
  tick.title = chosen ? "Chosen: this page prints" : "Choose this page";
  tick.innerHTML = chosen ? "&#10003;" : "";
  tick.onclick = () => togglePage(entry, n);
  card.appendChild(tick);

  const label = document.createElement("div");
  label.className = "thumb-label";
  label.textContent = String(n) + (place.clipped ? " (cut off)" : "");
  card.appendChild(label);
  return card;
}

// "All files": the first page of each one, with its name. A tap goes to that file.
function makeFileThumb(entry) {
  let card;
  if (entry.pdf) {
    card = makeThumb(entry, 1);
    card.classList.remove("chosen", "dimmed");
    card.querySelector(".tick").remove();
  } else { // still on its way, or no preview: an empty sheet
    card = document.createElement("div");
    card.className = "thumb";
    card.innerHTML = '<button type="button" class="paper"></button><div class="thumb-label"></div>';
    setPaperShape(card.firstChild, 210 / 297);
  }
  const paper = card.querySelector(".paper"), label = card.querySelector(".thumb-label");
  paper.title = "See " + entry.name;
  paper.setAttribute("aria-label", paper.title);
  paper.onclick = () => selectFile(entry);
  label.className = "thumb-label file-name";
  label.textContent = entry.name;
  return card;
}

// Pages are drawn when they scroll into view, one at a time: a file with many
// pages would otherwise freeze an old phone drawing pages nobody has looked at.
let thumbQueue = Promise.resolve();
function drawWhenSeen(entry, n, holder) {
  const draw = () => {
    thumbQueue = thumbQueue.then(() => {
      if (!holder.isConnected) return; // the list was rebuilt while this waited
      return drawPageInto(entry, n, holder, Math.ceil((holder.clientWidth || 260) / 20) * 20);
    });
  };
  if (!window.IntersectionObserver) { setTimeout(draw); return; }
  new IntersectionObserver((seen, watcher) => {
    if (!seen.some((item) => item.isIntersecting)) return;
    watcher.disconnect();
    draw();
  }).observe(holder);
}

// Renders a page once per size and reuses the picture after that.
async function drawPageInto(entry, n, holder, cssWidth) {
  // Let the caller put the holder on the page first (it is still being
  // built when this is called).
  await null;
  const key = n + "@" + cssWidth;
  let picture = entry.pictures.get(key);
  if (!picture) {
    try {
      const page = await entry.pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (cssWidth * ratio) / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      // A blob, not toDataURL: it is made without freezing the page, and takes far less memory.
      const blob = await new Promise((done) => canvas.toBlob(done));
      canvas.width = canvas.height = 0;
      page.cleanup();
      picture = URL.createObjectURL(blob);
      entry.pictures.set(key, picture);
    } catch (err) {
      return;
    }
  }
  if (!holder.isConnected) return;
  const img = document.createElement("img");
  img.alt = "Page " + n;
  img.src = picture;
  holder.innerHTML = "";
  holder.appendChild(img);
}

function togglePage(entry, n) {
  // Picking pages by tapping replaces whatever was typed.
  entry.rangesBad = false;
  if (entry.chosen.has(n)) entry.chosen.delete(n);
  else entry.chosen.add(n);
  renderPrintModal();
  if (viewPage) renderPageView();
}

// {1,2,3,5} -> "1-3,5"
function rangesText(set) {
  const pages = [...set].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    parts.push(j > i ? pages[i] + "-" + pages[j] : String(pages[i]));
    i = j;
  }
  return parts.join(",");
}

// "1-3, 5" -> {1,2,3,5}; null if it can't be understood.
function parseRanges(text, pageCount) {
  const clean = String(text || "").replace(/\s+/g, "");
  const out = new Set();
  if (!clean) return out;
  if (!/^[0-9]+(-[0-9]+)?(,[0-9]+(-[0-9]+)?)*$/.test(clean)) return null;
  for (const part of clean.split(",")) {
    const [a, b] = part.split("-").map((x) => parseInt(x, 10));
    const from = Math.min(a, b || a);
    const to = Math.max(a, b || a);
    if (from < 1 || (pageCount && to > pageCount)) return null;
    for (let n = from; n <= to && out.size <= 5000; n++) out.add(n);
  }
  return out;
}

function renderRangesField() {
  const entry = activeEntry();
  const input = $("optRanges");
  const note = $("rangesNote");
  // Something typed that can't be understood stays as typed, with its
  // warning, rather than quietly turning back into the last good choice -
  // that choice could be just the first page of what was being typed
  // ("1" on the way to "12"), and Print would then print only that.
  if (entry && entry.rangesBad) {
    if (document.activeElement !== input) input.value = entry.rangesTyped || "";
    note.className = "field-note error";
    note.textContent = entry.pageCount
      ? "Use page numbers from 1 to " + entry.pageCount + ", like 1-3 or 2,5."
      : "Use page numbers like 1-3 or 2,5.";
    input.disabled = entry.status === "error";
    return;
  }
  if (document.activeElement !== input) input.value = entry ? rangesText(entry.chosen) : "";
  note.className = "field-note";
  note.textContent = entry && entry.pageCount ? "This file has " + entry.pageCount + (entry.pageCount === 1 ? " page." : " pages.") : "";
  input.disabled = !entry || entry.status === "error";
}

function onRangesTyped() {
  const entry = activeEntry();
  if (!entry) return;
  const parsed = parseRanges($("optRanges").value, entry.pageCount);
  const note = $("rangesNote");
  entry.rangesBad = parsed === null;
  entry.rangesTyped = $("optRanges").value;
  if (parsed === null) {
    note.className = "field-note error";
    note.textContent = entry.pageCount
      ? "Use page numbers from 1 to " + entry.pageCount + ", like 1-3 or 2,5."
      : "Use page numbers like 1-3 or 2,5.";
    return;
  }
  entry.chosen = parsed;
  renderFileList();
  renderPreview();
  note.className = "field-note";
  note.textContent = entry.pageCount ? "This file has " + entry.pageCount + (entry.pageCount === 1 ? " page." : " pages.") : "";
}

function renderSegments() {
  const opts = entryLayout(settingsEntry());
  $("optStaple").checked = !!opts.staple;
  $("optMargin").checked = !!opts.margin;
  for (const [id, key] of [["segOrientation", "orientation"], ["segScaling", "scaling"]]) {
    for (const button of $(id).querySelectorAll("button")) {
      const on = button.dataset.value === opts[key];
      button.classList.toggle("on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }
}

function setupSegments() {
  for (const [id, key] of [["optStaple", "staple"], ["optMargin", "margin"]]) {
    $(id).addEventListener("change", () => {
      const entry = settingsEntry();
      if (entry) updateEntryOption(entry, key, $(id).checked);
      renderPreview();
      if (viewPage) renderPageView();
    });
  }
  for (const [id, key] of [["segOrientation", "orientation"], ["segScaling", "scaling"]]) {
    for (const button of $(id).querySelectorAll("button")) {
      button.addEventListener("click", () => {
        const entry = settingsEntry();
        if (entry) updateEntryOption(entry, key, button.dataset.value);
        renderSegments();
        renderPreview();
        if (viewPage) renderPageView();
      });
    }
  }
}

function updatePrintButton() {
  const button = $("printButton");
  const ready = pendingFiles.filter((e) => e.status === "ready");
  const waiting = pendingFiles.some((e) => e.status === "uploading" || e.status === "preparing");
  const noPrinter = ready.find((e) => !printersFor(e).length);
  const prints = printPlan(ready, printersFor).length;
  button.disabled = !!noPrinter || waiting || !ready.length;
  const noneWorking = printers.length > 0 && printers.every((p) => p.broken);
  button.textContent = noneWorking ? "No printer is working right now" : noPrinter && printers.length > 1
    ? (pendingFiles.length > 1 ? "Choose a printer for " + (noPrinter.own ? noPrinter.name : "all files") : "Choose a printer first")
    : waiting ? "Getting it ready..." :
    ready.length > 1 ? "Print " + ready.length + " files" + (prints !== ready.length ? " (" + prints + " prints)" : "") : prints > 1 ? "Print on " + prints + " printers" : "Print";
  // Not when every file is already in the bucket (printing the bucket).
  $("bucketButton").hidden = !pendingFiles.some((e) => !e.inBucket);
  $("bucketButton").disabled = waiting || !ready.some((e) => !e.inBucket);
}

// --- one page, large -----------------------------------------------------------

function openPageView(n) {
  viewPage = n;
  $("pageView").hidden = false;
  renderPageView();
}

function closePageView() {
  viewPage = 0;
  $("pageView").hidden = true;
  $("pvStage").innerHTML = "";
}

function renderPageView() {
  const entry = activeEntry();
  if (!entry || !entry.pdf || !viewPage) return;
  $("pvTitle").textContent = "Page " + viewPage + " of " + entry.pageCount;
  const size = entry.pageSizes[viewPage] || entry.pageSizes[1] || [595, 842];
  const place = placeOnPaper(entry, size[0], size[1], viewPage);
  const stage = $("pvStage");
  stage.innerHTML = "";
  const paper = document.createElement("div");
  paper.className = "paper big";
  const cs = typeof getComputedStyle === "function" ? getComputedStyle(stage) : null;
  const pad = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 28;
  const maxW = Math.max(120, Math.min((stage.clientWidth || 600) - pad, 900) - 8);
  const maxH = Math.max(window.innerHeight - 190, 240);
  const width = Math.min(maxW, maxH * place.ratio);
  paper.style.width = width + "px";
  paper.style.height = width / place.ratio + "px";
  const holder = document.createElement("div");
  holder.className = "page-img";
  holder.style.left = place.left * 100 + "%";
  holder.style.top = place.top * 100 + "%";
  holder.style.width = place.width * 100 + "%";
  holder.style.height = place.height * 100 + "%";
  paper.appendChild(holder);
  stage.appendChild(paper);
  // Rendered in steps of 100 px so a few sizes are reused as it's resized.
  drawPageInto(entry, viewPage, holder, Math.max(200, Math.ceil((width * place.width) / 100) * 100));

  const chosen = entry.chosen.has(viewPage);
  const choose = $("pvChoose");
  choose.className = "pv-choose" + (chosen ? " on" : "");
  choose.innerHTML = chosen ? "&#10003; Chosen" : "Choose this page";
  choose.hidden = entry.pageCount < 2;
  $("pvPrev").disabled = viewPage <= 1;
  $("pvNext").disabled = viewPage >= entry.pageCount;
}

function setupPageView() {
  $("pvClose").onclick = closePageView;
  $("pageView").addEventListener("click", (event) => {
    if (event.target.id === "pageView") closePageView();
  });
  $("pvPrev").onclick = () => { if (viewPage > 1) { viewPage--; renderPageView(); } };
  $("pvNext").onclick = () => { viewPage++; renderPageView(); };
  $("pvChoose").onclick = () => { const e = activeEntry(); if (e) togglePage(e, viewPage); };
  document.addEventListener("keydown", (event) => {
    if (!viewPage) return;
    if (event.key === "ArrowLeft") $("pvPrev").click();
    if (event.key === "ArrowRight" && !$("pvNext").disabled) $("pvNext").click();
  });
  window.addEventListener("resize", () => { if (viewPage) renderPageView(); });
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// --- choosing a printer ----------------------------------------------------

function syncDefaultPrinters() {
  const usable = printers.filter((p) => !p.broken);
  if (!chosenPrinterId || !usable.some((p) => p.id === chosenPrinterId)) {
    chosenPrinterId = usable.length === 1 ? usable[0].id : null;
  }
  for (const e of [shared, ...pendingFiles]) {
    for (const id of [...e.printerIds]) {
      if (!printers.some((p) => p.id === id)) e.printerIds.delete(id);
    }
    if (!e.printerIds.size && !e.customPrinters && chosenPrinterId) {
      e.printerIds.add(chosenPrinterId);
    }
    clampEntryOptions(e);
  }
}

function updateEntryOption(entry, key, value) {
  entry.options[key] = value;
  clampEntryOptions(entry);
  settingsChanged(entry);
}

function renderPrinterPick() {
  const box = $("printerPick");
  box.innerHTML = "";

  // Every printer, off ones too: a printer that goes off for a moment must
  // not drop out of the list and leave the job pointed at a different one.
  const list = printers;

  if (!list.length) {
    box.innerHTML =
      '<div class="page-message warn" style="margin:0">No printers are set up yet. ' +
      "Run <strong>PrintBridge Setup</strong> on the computer the printer is plugged into " +
      "and choose &ldquo;This computer shares a printer&rdquo;. Its printers then appear here by themselves.</div>";
    chosenPrinterId = null;
    renderFailoverLine();
    updatePrintButton();
    return;
  }

  // Keep the choice while that printer exists. Never swap in another one
  // by ourselves: with more than one, the person chooses.
  const usable = list.filter((p) => !p.broken);
  syncDefaultPrinters();

  if (pendingFiles.length > 1 && usable.length > 1) {
    box.appendChild(printerSelect(settingsEntry(), usable));
    renderFailoverLine();
    updatePrintButton();
    return;
  }

  const entry = activeEntry();
  const activeSet = new Set((entry ? printersFor(entry) : (selectedPrinter() ? [selectedPrinter()] : [])).map((p) => p.id));

  const head = document.createElement("div");
  head.className = "printer-pick-head";
  const label = document.createElement("label");
  label.textContent = !usable.length ? "No printer is working right now"
    : list.length === 1 ? "Printing on"
    : activeSet.size ? "Which printer?" : "Which printer? Tap one";
  head.appendChild(label);
  box.appendChild(head);

  const pick = document.createElement("div");
  pick.className = "printer-pick";

  for (const printer of list) {
    const kind = KINDS[printer.kind] || KINDS.unknown;
    const brand = brandOf(printer.name);
    const color = printer.capabilities && printer.capabilities.color;
    const option = document.createElement("button");
    option.type = "button";
    const selected = activeSet.has(printer.id);
    option.className = "printer-option kind-" + (KINDS[printer.kind] ? printer.kind : "unknown") +
      (selected ? " selected" : "") + (printer.online ? "" : " is-off") + (printer.broken ? " is-broken" : "") +
      (color === true ? " is-colour" : color === false ? " is-mono" : "");
    option.setAttribute("aria-pressed", selected ? "true" : "false");
    option.innerHTML =
      '<span class="ptype" aria-hidden="true">' + kind.icon + "</span>" +
      '<span class="grow"><span class="pname">' + escapeHtml(printer.label || printer.name) + "</span>" +
      '<span class="chips">' +
      (brand ? '<span class="chip brand" style="--brand:' + brand.color + '">' + brand.name + "</span>" : "") +
      '<span class="chip kind">' + kind.name + "</span>" +
      (color === true ? '<span class="chip colour">Colour</span>' : color === false ? '<span class="chip mono">Black &amp; white</span>' : "") +
      sidesChip(printer.capabilities) +
      (printer.broken ? '<span class="chip broken">Out of order</span>' : "") +
      "</span>" +
      '<span class="pmeta"><span class="dot ' + (printer.online ? "on" : "off") + '"></span>' +
      escapeHtml(printer.computerName) + (printer.online ? "" : " - off right now, it will wait") + "</span>" +
      (printer.broken ? '<span class="pproblem">Marked out of order at the office. Choose another printer.</span>'
        : printer.online && printer.problem ? '<span class="pproblem">' + escapeHtml(printer.problem) + "</span>" : "") + "</span>";
    if (printer.broken) {
      option.disabled = true;
      option.setAttribute("aria-disabled", "true");
    }
    option.onclick = () => {
      if (printer.broken) return;
      chosenPrinterId = printer.id;
      for (const e of [shared, ...pendingFiles]) {
        e.printerIds = new Set([printer.id]);
        e.customPrinters = false;
        clampEntryOptions(e);
      }
      renderPrinterChoices();
    };
    pick.appendChild(option);
  }

  box.appendChild(pick);
  renderFailoverLine();
  updatePrintButton();
}

// "Print on another one if this is off" - only offered when such a printer
// exists. Inkjet and laser may also stand in for each other (second, smaller
// tick box); dot matrix and receipt printers only for their own kind.
const OFFICE_SWAP = { inkjet: "laser", laser: "inkjet" };
function renderFailoverLine() {
  const entry = settingsEntry();
  const activePrinters = entry ? printersFor(entry) : (selectedPrinter() ? [selectedPrinter()] : []);
  if (activePrinters.length !== 1) { $("failoverLine").hidden = true; return; } // a fall-back could print twice on a chosen printer
  const printer = activePrinters[0];
  const kind = printer && KINDS[printer.kind] && printer.kind !== "unknown" ? printer.kind : null;
  const swap = kind && OFFICE_SWAP[kind];
  const same = kind && printers.some((p) => p.id !== printer.id && p.kind === kind && !p.broken);
  const other = swap && printers.some((p) => p.kind === swap && !p.broken);
  $("sameKindLine").hidden = !same;
  $("otherKindLine").hidden = !other;
  $("failoverLine").hidden = !same && !other;
  const mode = entry ? entry.tryOtherPrinter : "false";
  $("failover").checked = same && (mode === "same" || mode === "other");
  $("otherKind").checked = other && mode === "other";
  if (same) $("failoverLabel").textContent =
    "If this printer is off or fails, print on another " + KINDS[kind].name.toLowerCase() + " printer";
  const swapName = (swap === "inkjet" ? "an " : "a ") + (swap && KINDS[swap].name.toLowerCase()) + " printer instead";
  if (other) $("otherKindLabel").textContent = same
    ? "Or " + swapName
    : "If this printer is off or fails, print on " + swapName;
}

const PRINTER_ICON_BODY = '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/>';
const KINDS = {
  laser: { name: "Laser", icon: svgIcon(PRINTER_ICON_BODY + '<path d="M7 14h10v7H7z"/><path d="M6.5 12h2"/>') },
  inkjet: { name: "Inkjet", icon: svgIcon(PRINTER_ICON_BODY + '<path d="M7 14h6v7H7z"/><path d="M18 13.5c1.2 1.6 2 2.7 2 3.7a2 2 0 0 1-4 0c0-1 .8-2.1 2-3.7z" fill="currentColor"/>') },
  dotmatrix: { name: "Dot matrix", icon: svgIcon('<rect x="2" y="8" width="20" height="8" rx="2"/><path d="M6 8V3h12v5"/><path d="M6 13h12v9H6z"/><path d="M4 18h.01M4 21h.01M20 18h.01M20 21h.01M9 16h.01M12 16h.01M15 16h.01" stroke-width="2.4"/>') },
  thermal: { name: "Receipt", icon: svgIcon('<path d="M6 2h12v20l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 22z"/><path d="M9 7h6M9 11h6M9 15h4"/>') },
  unknown: { name: "Printer", icon: svgIcon(PRINTER_ICON_BODY + '<path d="M7 14h10v7H7z"/>') },
};
function svgIcon(inner) {
  return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + inner + "</svg>";
}

// The maker, from the printer's name, with a colour of its own.
const BRANDS = [
  [/\b(hp|hewlett|laserjet|deskjet|officejet)/i, "HP", "#0b74c4"],
  [/epson|\b(LQ|LX|FX|DFX|TM)[-\s]?\d/i, "Epson", "#1c2f8c"],
  [/canon|pixma|\bLBP/i, "Canon", "#c8102e"],
  [/brother/i, "Brother", "#5b3fa6"],
  [/samsung/i, "Samsung", "#1f4e9c"],
  [/xerox/i, "Xerox", "#d4351c"],
  [/ricoh/i, "Ricoh", "#a3123a"],
  [/kyocera|ecosys/i, "Kyocera", "#7a1f5c"],
  [/konica|bizhub/i, "Konica Minolta", "#00539b"],
  [/lexmark/i, "Lexmark", "#217a32"],
  [/\boki|okidata|microline/i, "OKI", "#b0480f"],
  [/pantum/i, "Pantum", "#2b6f6a"],
  [/panasonic/i, "Panasonic", "#1d3f8f"],
  [/sharp/i, "Sharp", "#9c1f2a"],
  [/tally/i, "Tally", "#6b5a17"],
  [/zebra/i, "Zebra", "#333333"],
];
function brandOf(name) {
  const found = BRANDS.find(([pattern]) => pattern.test(name || ""));
  return found ? { name: found[1], color: found[2] } : null;
}

function selectedPrinter() {
  return printers.find((p) => p.id === chosenPrinterId && !p.broken) || null;
}

// The usable printers this file goes to.
function printersFor(entry) {
  if (!entry) return [];
  if (entry.printerIds && entry.printerIds.size) {
    return [...entry.printerIds].map((id) => printers.find((p) => p.id === id)).filter((p) => p && !p.broken);
  }
  const printer = !entry.customPrinters ? selectedPrinter() : null;
  return printer ? [printer] : [];
}

// Sends jobs for different printers at the same time. Two jobs on the same
// printer run in order (so fronts and backs don't mix); jobs for the same file
// wait only for the earlier job to send its /api/print request (keepHeld) so
// the last job does not remove the held file too early.
async function dispatchPrintJobs(jobs, runOne) {
  const byPrinter = new Map();
  const byEntry = new Map();
  const tasks = jobs.map((job) => {
    const prevPrinter = byPrinter.get(job.printer.id) || Promise.resolve();
    const entryKey = job.entry && (job.entry.key !== undefined ? job.entry.key : job.entry);
    const prevEntry = byEntry.get(entryKey) || Promise.resolve();
    let markSent;
    const sentPromise = new Promise((resolve) => { markSent = resolve; });
    byEntry.set(entryKey, sentPromise);
    const task = Promise.all([prevPrinter, prevEntry]).then(() => runOne(job, markSent)).finally(() => markSent());
    byPrinter.set(job.printer.id, task.catch(() => {}));
    return task;
  });
  return Promise.all(tasks);
}

// Every print to make, file by file: { entry, printer, last }. "last" is a file's
// final printer, the one that takes the held file (the others only copy it).
function printPlan(entries, printerFor) {
  const jobs = [];
  for (const entry of entries) {
    const list = printerFor(entry);
    list.forEach((printer, i) => jobs.push({ entry, printer, last: i === list.length - 1 }));
  }
  return jobs;
}

// "3 files on 2 printers (5 prints)." for the 7-second screen.
function describePlan(jobs) {
  const files = new Set(jobs.map((j) => j.entry));
  const where = new Map(jobs.map((j) => [j.printer.id, j.printer]));
  const what = files.size > 1 ? files.size + " files" : jobs[0].entry.name;
  const printer = jobs[0].printer;
  return where.size === 1 ? what + " on " + (printer.label || printer.name) + "." : what + " on " + where.size + " printers (" + jobs.length + " prints).";
}

// What every one of these printers can do together: an option is offered only
// when all of them have it (colour: when any has it, the rest print black and white).
function commonAbilities(list) {
  const caps = list.map((p) => p.capabilities || {});
  const lists = caps.map((c) => (Array.isArray(c.paperSizes) ? c.paperSizes : [])).filter((l) => l.length);
  const papers = lists.length ? lists[0].filter((size) => lists.every((l) => l.includes(size))) : [];
  const sides = caps.every((c) => c.duplex === true) ? "two" : caps.every((c) => c.duplexByHand === true) ? "hand" : "";
  const notes = [];
  if (list.length > 1) {
    if (!sides && caps.some((c) => c.duplex === true || c.duplexByHand === true)) notes.push("Both sides isn't offered, because not every chosen printer can do it.");
    if (caps.some((c) => c.color === true) && !caps.every((c) => c.color === true)) notes.push("Colour prints in black and white on the printers that can't do colour.");
    if (lists.length > 1 && lists.some((l) => l.length !== papers.length)) notes.push("Only paper sizes that every chosen printer has are offered.");
  }
  return {
    papers,
    color: caps.some((c) => c.color === true),
    sides,
    maxCopies: Math.min(99, ...caps.map((c) => Number(c.maxCopies) || 99)),
    noRanges: caps.some((c) => c.pageRanges === false),
    notes,
  };
}

function clampEntryOptions(entry) {
  if (!entry) return;
  const chosen = printersFor(entry);
  if (!chosen.length) {
    entry.tryOtherPrinter = "false";
    return;
  }
  const ability = commonAbilities(chosen);
  let copies = Math.round(Number(entry.options.copies));
  if (!(copies >= 1)) copies = 1;
  if (copies > ability.maxCopies) copies = ability.maxCopies;
  entry.options.copies = copies;

  if (ability.papers.length > 0) {
    if (!ability.papers.includes(entry.options.paper)) {
      const first = (chosen[0].capabilities || {}).defaultPaper;
      entry.options.paper = ability.papers.includes(first) ? first : ability.papers.includes("A4") ? "A4" : ability.papers[0];
    }
  } else {
    entry.options.paper = null;
  }

  if (!ability.color) entry.options.color = "monochrome";
  else if (entry.options.color !== "color" && entry.options.color !== "monochrome") entry.options.color = "monochrome";

  if (ability.sides === "two") {
    if (!["one-sided", "two-sided-long-edge", "two-sided-short-edge"].includes(entry.options.sides)) entry.options.sides = "one-sided";
  } else if (ability.sides === "hand") {
    if (!["one-sided", HAND_FLIP].includes(entry.options.sides)) entry.options.sides = "one-sided";
  } else {
    entry.options.sides = "one-sided";
  }

  if (chosen.length !== 1) {
    entry.tryOtherPrinter = "false";
  } else {
    const printer = chosen[0];
    const kind = printer && KINDS[printer.kind] && printer.kind !== "unknown" ? printer.kind : null;
    const swap = kind && OFFICE_SWAP[kind];
    const same = !!(kind && printers.some((p) => p.id !== printer.id && p.kind === kind && !p.broken));
    const other = !!(swap && printers.some((p) => p.kind === swap && !p.broken));
    if (entry.tryOtherPrinter === "other" && !other) entry.tryOtherPrinter = same ? "same" : "false";
    else if (entry.tryOtherPrinter === "same" && !same) entry.tryOtherPrinter = "false";
    else if (entry.tryOtherPrinter !== "same" && entry.tryOtherPrinter !== "other") entry.tryOtherPrinter = "false";
  }
}

function renderSettingsScope() {
  const scope = $("settingsScope");
  const entry = activeEntry();
  scope.hidden = pendingFiles.length < 2 || !entry;
  if (scope.hidden) return;
  const own = pendingFiles.filter((e) => e.own);
  $("settingsScopeName").textContent = ownScope ? "Settings for " + entry.name + " only"
    : !own.length ? "Settings for all " + pendingFiles.length + " files"
    : own.length === pendingFiles.length ? "Every file has its own settings"
    : "Settings for all files except " + (own.length === 1 ? own[0].name : own.length + " with their own");
  $("ownReset").hidden = !ownScope || !(ownText(entry) || entry.chosen.size || entry.rangesBad);
}

// What is switched on under "More settings", so nothing is on unseen while it is closed.
function renderMoreSummary() {
  const entry = settingsEntry(), o = entryLayout(entry), on = [];
  if (o.orientation !== "auto") on.push(o.orientation);
  if (o.scaling === "actual") on.push("actual size");
  if (o.staple) on.push("staple space");
  if (o.margin) on.push("2 cm left space");
  if (entry && entry.tryOtherPrinter !== "false") on.push("backup printer");
  $("moreInUse").textContent = on.length ? "On: " + on.join(", ") : "";
}

// The tiles, the file rows, the options and the preview, after a printer or file changed.
function renderPrinterChoices() {
  renderPrinterPick();
  renderFileList();
  renderOptions();
  renderSegments();
  renderMoreSummary();
  renderRangesField();
  renderPreview();
  updatePrintButton();
}

// Show only the settings the active file's chosen printer(s) can do.
function renderOptions() {
  const box = $("options");
  const entry = settingsEntry();
  const wholeFile = pendingFiles.length > 1 && !ownScope; // pages are a matter of one file
  let chosen = entry ? printersFor(entry) : [];
  if (!chosen.length && !entry && selectedPrinter()) chosen = [selectedPrinter()];
  box.innerHTML = "";
  if (!chosen.length) {
    $("rangesField").hidden = wholeFile;
    return;
  }

  if (entry) clampEntryOptions(entry);
  const opts = entry ? entry.options : defaultEntryOptions();
  const ability = commonAbilities(chosen);
  const papers = ability.papers;
  const maxCopies = ability.maxCopies;

  const copies = document.createElement("input");
  copies.type = "number";
  copies.id = "optCopies";
  copies.min = "1";
  copies.max = String(maxCopies);
  copies.value = String(opts.copies || 1);
  // Typing 150 would silently print 99: keep it within what is allowed, in view.
  const saveCopies = (fixInput) => {
    let n = Math.round(Number(copies.value));
    if (!(n >= 1)) n = 1;
    if (n > maxCopies) n = maxCopies;
    if (fixInput) copies.value = String(n);
    if (entry) updateEntryOption(entry, "copies", n);
  };
  copies.addEventListener("input", () => { if (/^\d+$/.test(copies.value.trim())) saveCopies(false); });
  copies.addEventListener("change", () => saveCopies(true));
  box.appendChild(field(wholeFile ? "Copies of each" : "Copies", copies));

  if (ability.sides === "two") {
    const sides = selectEl("optSides", [
      ["one-sided", "One side"],
      ["two-sided-long-edge", "Both sides (flip on long edge)"],
      ["two-sided-short-edge", "Both sides (flip on short edge)"],
    ], opts.sides || "one-sided");
    sides.addEventListener("change", () => {
      if (entry) { updateEntryOption(entry, "sides", sides.value); renderPreview(); }
    });
    box.appendChild(field("Sides", sides));
  } else if (ability.sides === "hand") {
    const sides = selectEl("optSides", [
      ["one-sided", "One side"],
      [HAND_FLIP, "Both sides (you turn the paper over)"],
    ], opts.sides || "one-sided");
    sides.addEventListener("change", () => {
      if (entry) { updateEntryOption(entry, "sides", sides.value); renderPreview(); }
    });
    box.appendChild(field("Sides", sides));
  }

  if (ability.color) {
    const color = selectEl("optColor", [
      ["monochrome", "Black & white"],
      ["color", "Colour"],
    ], opts.color || "monochrome");
    color.addEventListener("change", () => {
      if (entry) updateEntryOption(entry, "color", color.value);
    });
    box.appendChild(field("Colour", color));
  }

  if (papers.length > 0) {
    const paper = selectEl("optPaper", papers.map((p) => [p, p]), opts.paper || papers[0]);
    paper.addEventListener("change", () => {
      if (entry) updateEntryOption(entry, "paper", paper.value);
      renderPreview();
      if (viewPage) renderPageView();
    });
    box.appendChild(field("Paper size", paper));
  }

  $("rangesField").hidden = ability.noRanges || wholeFile;
  if (ability.notes.length) {
    const note = document.createElement("div");
    note.className = "field-note";
    note.textContent = ability.notes.join(" ");
    box.appendChild(note);
  }
}

function field(labelText, control) {
  const wrap = document.createElement("div");
  wrap.className = "field";
  const label = document.createElement("label");
  label.textContent = labelText;
  label.setAttribute("for", control.id);
  wrap.appendChild(label);
  wrap.appendChild(control);
  return wrap;
}

function selectEl(id, pairs, selected) {
  const select = document.createElement("select");
  select.id = id;
  for (const [value, label] of pairs) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    if (value === selected) option.selected = true;
    select.appendChild(option);
  }
  return select;
}

async function loadPrinters(force) {
  // Never rebuild the form underneath someone who is filling it in.
  if (!force && !$("printModal").hidden) return;
  printers = await api("/api/printers");
  renderPrinterProblems();
}

// "Canon: paper jam" for everyone, so a stuck printer isn't taken for
// PrintBridge being broken. Comes from the printer's own computer.
function renderPrinterProblems() {
  const box = $("printerProblems");
  if (!box) return;
  const bad = printers.filter((p) => p.online && p.problem);
  const noneWorking = printers.length > 0 && printers.every((p) => p.broken);
  box.hidden = !bad.length && !noneWorking;
  box.innerHTML = (noneWorking ? '<div class="printer-problem-row"><strong>No printer is working right now.</strong></div>' : "") + bad.map((p) =>
    '<div class="printer-problem-row"><strong>' + escapeHtml(p.label || p.name) + ":</strong> " + escapeHtml(p.problem) + "</div>"
  ).join("") + (bad.length
    ? '<div class="hint">' + (bad.length > 1 ? "These printers need" : "This printer needs") +
      " fixing at the printer itself; PrintBridge is fine. Printouts for it wait up to 30 minutes, then are cancelled so they don't come out much later.</div>"
    : "");
  if (itContact && !box.hidden) box.appendChild(itButton());
}

// --- contact IT -------------------------------------------------------------

function setItContact(contact) {
  try { itContact = ItContact.clean(contact); } catch (err) { itContact = null; }
  try {
    if (itContact) localStorage.setItem(IT_KEY, JSON.stringify(itContact));
    else localStorage.removeItem(IT_KEY);
  } catch (err) { /* private mode: it just isn't remembered */ }
  renderHelpIt();
}

// What is typed into the message to IT, so they know what they're walking into.
function problemText() {
  const bad = printers.filter((p) => p.broken || p.problem || !p.online)
    .map((p) => (p.label || p.name) + ": " + (p.broken ? "marked out of order" : !p.online ? "offline" : p.problem));
  return ["PrintBridge problem", "From: " + (myName() || "someone"), $("helpMessage").value.trim()]
    .concat(bad, siteVersion ? "Version " + siteVersion : "", "Page: " + window.location.origin)
    .filter(Boolean).join("\n");
}

// What this page knows, as a file to attach to the message. No file names. (The
// fuller report, with a computer's own logs, is on its Check page.)
function pageReport() {
  return ["PrintBridge problem report (from the printing page)",
    "Made: " + new Date().toLocaleString(),
    "Version: " + (siteVersion || "unknown"),
    "From: " + (myName() || "someone"),
    "Page: " + window.location.origin,
    "Connection to the printing website: " + (liveUpdatesBroken ? "lost" : "no problem noticed"),
    "Browser: " + navigator.userAgent,
    "",
    "== What's wrong ==",
    $("helpMessage").value.trim() || "(nothing typed)",
    "",
    "== Printers =="]
    .concat(printers.length ? printers.map((p) => (p.label || p.name) + (p.computerName ? " (on " + p.computerName + ")" : "") + ": " +
      (p.broken ? "marked out of order" : !p.online ? "offline" : p.problem || "no problem reported")) : ["(none listed)"])
    .join("\r\n") + "\r\n";
}

function saveReport() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([pageReport()], { type: "text/plain;charset=utf-8" }));
  a.download = "PrintBridge-report-" + new Date().toISOString().slice(0, 10) + ".txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

function renderHelpIt() {
  const box = $("helpIt");
  box.hidden = !itContact;
  box.textContent = "";
  if (!itContact) return;
  const add = (tag, className, text) => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text || "";
    box.appendChild(el);
    return el;
  };
  add("h3", "it-title", "Contact IT");
  // Names and numbers are never run through the page translator.
  const who = [itContact.name, itContact.phone && "Phone " + itContact.phone,
    itContact.whatsapp && itContact.whatsapp !== itContact.phone && "WhatsApp " + itContact.whatsapp, itContact.email].filter(Boolean);
  add("p", "hint it-who notranslate", who.join(" · ")).setAttribute("translate", "no");
  // Only where a file can be attached: not for a phone number alone.
  const by = [itContact.whatsapp && "WhatsApp", itContact.email && "Email"].filter(Boolean).join(" or ");
  if (by) {
    const steps = add("ol", "it-steps");
    for (const step of ["Press Save problem report.", "Press " + by + ".", "Attach the saved file (look in Downloads), then send."]) {
      steps.appendChild(document.createElement("li")).textContent = step;
    }
    const save = add("button", "secondary it-save", "Save problem report");
    save.type = "button";
    save.onclick = () => { saveReport(); save.textContent = "Saved. Save again"; };
  }
  const row = add("div", "it-actions");
  for (const link of ItContact.links(itContact, problemText())) {
    const a = document.createElement("a");
    a.className = "button it-" + link.kind;
    a.href = link.href;
    a.textContent = link.label;
    if (link.kind === "whatsapp") { a.target = "_blank"; a.rel = "noopener"; }
    row.appendChild(a);
  }
  if (by && itContact.phone) add("p", "hint it-call", "Calling? No file needed.");
}

function openHelp() {
  $("helpFormMessage").className = "modal-message";
  $("helpFormMessage").textContent = "";
  $("helpMessage").value = "";
  renderHelpIt();
  $("helpModal").hidden = false;
}

function itButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "it-link";
  button.textContent = "Contact IT";
  button.onclick = openHelp;
  return button;
}

// Adds "Contact IT" to the message at the top of the page.
function offerIt() {
  if (itContact) $("pageMessage").append(" ", itButton());
}

// --- sending the job -------------------------------------------------------

function setupPrintModal() {
  $("closePrintModal").onclick = closePrintModal;
  $("printModal").addEventListener("click", (event) => {
    if (event.target.id === "printModal") closePrintModal();
  });
  $("printButton").addEventListener("click", submitPrint);
  $("bucketButton").addEventListener("click", addToBucket);
  $("bucketPrint").addEventListener("click", () => openHeldFiles(bucket, true));
  $("ownReset").onclick = sameAsOthers;
  const saveFailover = (event) => {
    const entry = settingsEntry();
    if (!entry) return;
    if (event && event.target === $("failover") && !$("failover").checked) {
      $("otherKind").checked = false;
    } else if (event && event.target === $("otherKind") && $("otherKind").checked && !$("sameKindLine").hidden) {
      $("failover").checked = true;
    }
    entry.tryOtherPrinter = $("otherKind").checked ? "other" : $("failover").checked ? "same" : "false";
    settingsChanged(entry);
  };
  $("failover").addEventListener("change", saveFailover);
  $("otherKind").addEventListener("change", saveFailover);
  $("countdownNow").addEventListener("click", () => sendPrints(stopCountdown()));
  $("countdownEdit").addEventListener("click", editCountdown);
  $("countdownCancel").addEventListener("click", cancelCountdown);
  $("flipContinue").addEventListener("click", () => answerFlip(true));
  $("flipStop").addEventListener("click", () => answerFlip(false));
  // Answered on the other screen: this box closes too.
  setInterval(() => { if (flipShown) checkFlips(); }, 3000);
  $("optRanges").addEventListener("input", onRangesTyped);
  $("optRanges").addEventListener("blur", renderRangesField);
  setupSegments();
  setupPageView();
}

async function submitPrint() {
  const box = $("printMessage");
  box.className = "modal-message";
  box.textContent = "";

  const ready = pendingFiles.filter((e) => e.status === "ready");
  const unclear = ready.find((e) => e.rangesBad);
  if (unclear) {
    if (pendingFiles.length > 1) selectFile(unclear); // its Pages box is there
    $("optRanges").focus();
    box.className = "modal-message error";
    box.textContent = "Check the pages to print" + (ready.length > 1 ? " for " + unclear.name : "") +
      ": use page numbers from 1 to " + (unclear.pageCount || "the last page") + ", like 1-3 or 2,5.";
    return;
  }
  const noPrinter = ready.find((e) => !printersFor(e).length);
  if (noPrinter || !ready.length) {
    box.className = "modal-message error";
    box.textContent = noPrinter
      ? (pendingFiles.length > 1 ? "Choose a printer for " + noPrinter.name + "." : "Pick a printer first.")
      : "There's nothing ready to print yet.";
    return;
  }

  const jobs = printPlan(ready, printersFor).map((job) => {
    clampEntryOptions(job.entry);
    const o = job.entry.options;
    return {
      entry: job.entry,
      printer: job.printer,
      last: job.last,
      options: {
        paper: o.paper,
        color: o.color,
        sides: o.sides,
        copies: o.copies,
        orientation: o.orientation,
        scaling: o.scaling,
        staple: o.staple,
        margin: o.margin,
      },
      tryOtherPrinter: printersFor(job.entry).length > 1 ? "false" : (job.entry.tryOtherPrinter || "false"),
    };
  });
  startCountdown({ jobs, ready });
}

// --- "Printing in 7 seconds": time to cancel or change it -------------------
//
// Nothing goes to the queue until the time is up (or Print now), so Cancel
// really cancels and Edit returns to the screen exactly as it was. The queue
// order is the moment it is sent.

const COUNTDOWN_SECONDS = 7;
let countdown = null; // { jobs, ready, left, timer }

function startCountdown(plan) {
  closePageView();
  $("printModal").hidden = true;
  countdown = plan;
  plan.left = COUNTDOWN_SECONDS;
  showCountdownSeconds(plan.left);
  $("countdownWhat").textContent = describePlan(plan.jobs);
  const bar = document.querySelector(".countdown-bar");
  bar.classList.remove("run");
  void bar.offsetWidth; // restart the animation
  bar.classList.add("run");
  $("sendCountdown").hidden = false;
  $("countdownCancel").focus();
  plan.timer = setInterval(() => {
    plan.left -= 1;
    if (plan.left <= 0) sendPrints(stopCountdown());
    else showCountdownSeconds(plan.left);
  }, 1000);
}

function showCountdownSeconds(n) {
  $("countdownSecs").textContent = n;
  $("countdownUnit").textContent = n === 1 ? "second" : "seconds";
}

// Printers may have changed while this screen was away (marked out of order, switched off).
async function refreshPrintersNow() {
  const epoch = modalEpoch;
  const before = JSON.stringify(printers.map((p) => [p.id, p.broken, p.online, p.kind, p.label, p.name, p.problem]));
  try { await loadPrinters(true); } catch (err) { return; }
  if (epoch !== modalEpoch || $("printModal").hidden) return;
  const after = JSON.stringify(printers.map((p) => [p.id, p.broken, p.online, p.kind, p.label, p.name, p.problem]));
  if (before === after) return;
  const focusedId = document.activeElement && document.activeElement.id;
  syncDefaultPrinters();
  renderPrinterChoices();
  if (focusedId && $(focusedId)) $(focusedId).focus();
}

function stopCountdown() {
  const plan = countdown;
  if (plan) clearInterval(plan.timer);
  countdown = null;
  $("sendCountdown").hidden = true;
  return plan;
}

function editCountdown() {
  if (!stopCountdown()) return;
  $("printModal").hidden = false;
  updatePrintButton();
  $("printButton").focus();
  refreshPrintersNow();
}

function cancelCountdown() {
  if (!stopCountdown()) return;
  const kept = pendingFiles.length > 0 && pendingFiles.every((e) => e.inBucket);
  const fromProgram = pendingFiles.some((e) => e.fromPrinter && !e.inBucket);
  closePrintModal();
  setPageMessage("Cancelled. Nothing was printed" + (kept ? "; your files are still in your bucket."
    : fromProgram ? ". Print it from your program again if you still need it." : "."), "ok");
  pageMessageTimer = setTimeout(() => setPageMessage(null), 6000);
}

async function sendPrints(plan) {
  if (!plan) return;
  const { jobs } = plan;
  rememberPrinter(jobs);
  const button = $("printButton");
  const box = $("printMessage");
  $("printModal").hidden = false;
  button.disabled = true;
  button.textContent = "Sending...";
  sending = true;

  const label = myName() || "Someone";
  const failed = [];
  const partialNotes = [];
  let sent = 0;
  const flipNotes = new Map();
  const drawFlipNotes = () => {
    if (!flipNotes.size) return;
    box.className = "modal-message";
    box.textContent = [...flipNotes.values()].join(" / ");
  };

  let noAnswer = false; // then the other files aren't tried one by one, each waiting as long
  const send = (job, opts, byHand, pageRanges, backPages) => noAnswer ? Promise.reject(new Error("Not sent.")) : api("/api/print", {
    method: "POST",
    signal: timeLimit(90 * 1000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      uploadId: job.entry.uploadId,
      printerId: job.printer.id,
      options: Object.assign({}, opts, byHand ? { sides: "one-sided" } : {}, { pageRanges }),
      tryOtherPrinter: byHand ? "false" : (job.tryOtherPrinter || "false"), // the backs must go to the same printer
      label,
      backPages,
      keepHeld: job.last ? undefined : "true", // the next printer still needs the file
    }),
  }).catch((err) => {
    if (err.name !== "AbortError" && err.name !== "TypeError") throw err; // the website's own answer
    noAnswer = true;
    throw new Error("The printing page didn't answer. It may still print: check the queue before printing it again.");
  });

  const several = jobs.some((j) => j.printer.id !== jobs[0].printer.id);
  await dispatchPrintJobs(jobs, async (job, markSent) => {
    const { entry } = job;
    const opts = job.options || defaultEntryOptions();
    const byHand = opts.sides === HAND_FLIP;
    const name = entry.name + (several ? " on " + (job.printer.label || job.printer.name) : "");
    const noteKey = job.printer.id + ":" + entry.key;
    try {
      if (byHand && !entry.pageCount && !entry.chosen.size) {
        throw new Error("Both sides by hand needs the page preview, which couldn't be shown for this file. Choose One side, or tick the pages to print.");
      }
      const halves = byHand ? handFlipHalves(entry) : null;
      if (!halves || !halves.backs.length) {
        await send(job, opts, byHand, halves ? halves.fronts.join(",") : rangesText(entry.chosen));
        markSent();
      } else {
        flipNotes.set(noteKey, "Printing the front sides of " + name + "...");
        drawFlipNotes();
        const first = await send(job, opts, byHand, halves.fronts.join(","), halves.backs.join(","));
        markSent();
        // The website sends the backs once somebody presses Continue, here or at
        // the printer. Waiting for that keeps the next file off this stack.
        const end = await waitForFlip(first.flipId, () => {
          flipNotes.set(noteKey, "Turn the paper over for " + name + ", then press Continue.");
          drawFlipNotes();
        });
        if (end.state !== "continued") {
          if (job.last) {
            entry.inBucket = false;
            entry.uploadId = null;
          }
          if (end.state === "stopped") {
            partialNotes.push(name + ": Only the front sides were printed.");
            entry.printed = true;
            sent += 1;
            return;
          }
          const why = end.state === "expired" ? "Nobody pressed Continue within an hour, so only the front sides were printed."
            : end.state === "lost" ? "The printing website restarted or couldn't be reached, so check whether the back sides printed."
            : end.state === "slow" ? "The front sides haven't printed after 15 minutes. If they do, the box to turn the paper over will still appear."
            : "The front sides " + (end.frontStatus === "cancelled" ? "were cancelled" : "didn't print") + ", so the backs weren't sent.";
          if (job.last) {
            entry.status = "error";
            entry.error = why;
          }
          throw new Error(why);
        }
      }
      entry.printed = true;
      sent += 1;
    } catch (err) {
      failed.push(name + ": " + err.message);
    } finally {
      flipNotes.delete(noteKey);
      drawFlipNotes();
    }
  });
  const skipped = pendingFiles.filter((e) => e.status === "error").map((e) => e.name + ": " + e.error);

  sending = false;
  button.disabled = false;
  updatePrintButton();
  loadBucket();

  if (failed.length && !sent) {
    box.className = "modal-message error";
    box.textContent = failed.join(" / ");
    renderPrintModal();
    refreshPrintersNow(); // it may be a printer that has just been marked out of order
    return;
  }

  closePrintModal();
  await loadQueue().catch(() => {});

  const problems = partialNotes.concat(failed, skipped);
  if (problems.length) {
    setPageMessage((partialNotes.length === sent && !failed.length && !skipped.length ? "" : "Sent " + sent + ", with a note: ") + problems.join(" / "), "warn");
  } else {
    const only = jobs[0].printer;
    setPageMessage(
      sent > 1
        ? "Sent " + sent + (several ? " prints to " + new Set(jobs.map((j) => j.printer.id)).size + " printers." : " files to " + (only.label || only.name) + ".")
        : "Sent to " + (only.label || only.name) + ". Go and collect it.",
      "ok"
    );
    pageMessageTimer = setTimeout(() => setPageMessage(null), 6000);
  }
}

// --- both sides by hand ----------------------------------------------------
//
// For a printer that can't turn the paper over itself: the front sides
// (1st, 3rd, 5th... chosen page) print first; the person turns the stack
// over and puts it back; then the backs print, last one first.
// shortcut: back order assumes the usual stack flip; confirm per printer model if pages come out mismatched.

const HAND_FLIP = "hand-long";

function sidesChip(caps) {
  if (!caps) return "";
  if (caps.duplex === true) return '<span class="chip sides">Both sides</span>';
  if (caps.duplexByHand === true) return '<span class="chip sides">Both sides by hand</span>';
  if (caps.duplex === false) return '<span class="chip sides">One side only</span>';
  return "";
}

function handFlipHalves(entry) {
  const pages = entry.chosen.size
    ? [...entry.chosen].sort((a, b) => a - b)
    : Array.from({ length: entry.pageCount || 1 }, (_, i) => i + 1);
  return {
    fronts: pages.filter((_, i) => i % 2 === 0),
    backs: pages.filter((_, i) => i % 2 === 1).reverse(),
  };
}

// The box shows for what this device sent, and for anything waiting at the
// printer this computer has. The first answer, on either screen, counts.
let flipShown = null; // the one in the box
let flipAsked = ""; // opened for this one (?flip=...), so it goes first
const flipAnswered = new Set(); // answered on this screen
let flipChecking = false;
let flipAgain = false;

async function checkFlips() {
  if (flipChecking) { flipAgain = true; return; }
  flipChecking = true;
  try {
    let list = await api("/api/flips").catch(() => null);
    if (Array.isArray(list)) {
      list = list.filter((f) => !flipAnswered.has(f.id)); // an answer older than ours
      const next = (flipShown && list.find((f) => f.id === flipShown.id)) ||
        list.find((f) => f.id === flipAsked) || list[0];
      if (next) showFlip(next);
      else if (flipShown) {
        if (!flipShown.mine) setPageMessage("That one is no longer waiting: it was answered on another screen, or cleared.", "ok");
        hideFlip();
      }
    }
  } finally {
    flipChecking = false;
    if (flipAgain) { flipAgain = false; checkFlips(); }
  }
}

function showFlip(flip) {
  if (flipShown && flipShown.id === flip.id) return;
  flipShown = flip;
  $("flipWhat").textContent = flip.fileName + (flip.mine ? "" : " from " + flip.label) + " on " + flip.printerName + ": " +
    flip.backs + (flip.backs === 1 ? " back side" : " back sides") + " to print.";
  $("flipMessage").textContent = "";
  $("flipContinue").disabled = $("flipStop").disabled = false;
  $("flipDialog").hidden = false;
  // A box that opened by itself never has a button ready under the Enter key.
  $(flip.mine && flip.id !== flipAsked ? "flipContinue" : "flipTitle").focus();
}

function hideFlip() {
  flipShown = null;
  $("flipDialog").hidden = true;
}

async function answerFlip(yes) {
  const flip = flipShown;
  if (!flip) return;
  $("flipContinue").disabled = $("flipStop").disabled = true;
  try {
    const now = await api("/api/flips/" + flip.id + "/answer", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ yes }),
    });
    flipAnswered.add(flip.id);
    hideFlip();
    if (now.state !== (yes ? "continued" : "stopped")) {
      setPageMessage(now.state === "failed" ? "The back sides couldn't be sent. Print it again." : "That one had already been answered on another screen.", "warn");
    }
  } catch (err) {
    $("flipMessage").textContent = err.message;
    $("flipContinue").disabled = $("flipStop").disabled = false;
  }
  checkFlips();
}

// Opened by the program on the printer's computer, perhaps for one already answered.
async function openFlip(id) {
  flipAsked = id;
  const flip = await api("/api/flips/" + encodeURIComponent(id)).catch(() => null);
  if (!flip || flip.state !== "turn") setPageMessage("That one has already been answered. Nothing more to do here.", "ok");
  checkFlips();
}

// Until it is settled: { state: "continued" | "stopped" | "failed" | "expired" | "lost" },
// or "slow" when the front sides haven't printed after 15 minutes: this screen is
// freed, and the box still comes if they do.
async function waitForFlip(id, onTurn) {
  const started = Date.now();
  while (Date.now() - started < 75 * 60 * 1000) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    let response = null;
    try { response = await fetch("/api/flips/" + id, { signal: timeLimit(20 * 1000) }); } catch (err) { continue; }
    if (response.status === 404) return { state: "lost" };
    const flip = response.ok ? await response.json().catch(() => null) : null;
    if (!flip) continue;
    if (flip.state === "turn") { onTurn(); checkFlips(); }
    else if (flip.state !== "printing") { checkFlips(); return flip; }
    else if (Date.now() - started > 15 * 60 * 1000) return { state: "slow" };
  }
  return { state: "lost" };
}

// --- the bucket -------------------------------------------------------------
//
// Files kept on the website to print later, all at once. They count in the
// queue only from the moment Print is pressed.

let bucket = [];

async function loadBucket() {
  try {
    bucket = await api("/api/bucket");
  } catch (err) {
    return; // keep showing what we had
  }
  renderBucket();
}

function renderBucket() {
  $("bucketCard").hidden = !bucket.length;
  $("bucketNote").textContent = "- " + bucket.length + (bucket.length === 1 ? " file" : " files");
  $("bucketPrint").textContent = bucket.length > 1 ? "Print bucket (" + bucket.length + " files)" : "Print bucket";
  const box = $("bucketList");
  box.innerHTML = "";
  for (const item of bucket) {
    const row = document.createElement("div");
    row.className = "file-chip";
    const name = document.createElement("span");
    name.className = "fname";
    name.textContent = item.fileName;
    row.appendChild(name);
    const left = document.createElement("span");
    left.className = "fsize";
    left.textContent = Math.max(1, Math.ceil(item.expiresInMs / 60000)) + " min left";
    row.appendChild(left);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.innerHTML = "&times;";
    remove.title = "Take it out of your bucket";
    remove.setAttribute("aria-label", "Take " + item.fileName + " out of your bucket");
    remove.onclick = async () => {
      remove.disabled = true;
      await fetch("/api/uploads/" + encodeURIComponent(item.id), { method: "DELETE" }).catch(() => {});
      loadBucket();
    };
    row.appendChild(remove);
    box.appendChild(row);
  }
}

async function addToBucket() {
  const box = $("printMessage");
  const adding = pendingFiles.filter((e) => e.status === "ready" && !e.inBucket);
  if (!adding.length) return;
  let added = adding.length;
  try {
    const answer = await api("/api/bucket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploadIds: adding.map((e) => e.uploadId) }),
    });
    if (answer && Number.isFinite(answer.added)) added = answer.added;
  } catch (err) {
    box.className = "modal-message error";
    box.textContent = err.message;
    return;
  }
  for (const entry of adding) entry.inBucket = true; // so closing keeps them
  closePrintModal();
  setPageMessage(
    (added > 1 ? "Added " + added + " files" : adding.length === 1 ? "Added " + adding[0].name : "Added 1 file") +
      (added < adding.length ? " (" + (adding.length - added) + " had expired)" : "") +
      " to your bucket. Print it when you're ready, within an hour.",
    "ok"
  );
  pageMessageTimer = setTimeout(() => setPageMessage(null), 6000);
  loadBucket();
}

// --- your name -------------------------------------------------------------

function setupNameModal() {
  $("welcomeSave").onclick = () => {
    const name = $("welcomeName").value.trim() || "Someone";
    setMyName(name);
    $("welcomeModal").hidden = true;
    if (afterWelcome) { const next = afterWelcome; afterWelcome = null; next(); }
  };
  $("welcomeName").addEventListener("keydown", (event) => {
    if (event.key === "Enter") $("welcomeSave").click();
  });

  $("nameChip").onclick = () => {
    $("nameInput").value = myName();
    $("nameModal").hidden = false;
    setTimeout(() => $("nameInput").focus(), 80);
  };
  $("closeName").onclick = () => { $("nameModal").hidden = true; };
  $("nameModal").addEventListener("click", (event) => {
    if (event.target.id === "nameModal") $("nameModal").hidden = true;
  });
  $("nameSave").onclick = () => {
    setMyName($("nameInput").value.trim() || "Someone");
    $("nameModal").hidden = true;
  };
  $("nameInput").addEventListener("keydown", (event) => {
    if (event.key === "Enter") $("nameSave").click();
  });
}

function setupEscapeToClose() {
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!$("flipDialog").hidden) return; // only its own buttons: a stray key mustn't stop a print
    if (!$("whatsNewModal").hidden) { $("whatsNewModal").hidden = true; return; }
    if (!$("sendCountdown").hidden) { editCountdown(); return; }
    if (!$("pageView").hidden) { closePageView(); return; }
    if (!$("printModal").hidden) { closePrintModal(); return; }
    if (!$("nameModal").hidden) { $("nameModal").hidden = true; return; }
    if (!$("helpModal").hidden) { $("helpModal").hidden = true; }
    // The welcome prompt deliberately has no escape - it's one box, and
    // the page needs a name before anything is worth doing.
  });
}

// --- help -------------------------------------------------------------------

let helpCooldownUntil = 0;

function setupHelpModal() {
  $("helpBtn").onclick = openHelp;
  $("helpMessage").addEventListener("input", renderHelpIt);
  $("closeHelp").onclick = () => { $("helpModal").hidden = true; };
  $("helpModal").addEventListener("click", (event) => {
    if (event.target.id === "helpModal") $("helpModal").hidden = true;
  });
  $("sendHelp").onclick = sendHelpRequest;
}

async function sendHelpRequest() {
  const button = $("sendHelp");
  const box = $("helpFormMessage");
  button.disabled = true;

  try {
    await api("/api/help", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: $("helpMessage").value, label: myName() || "Someone" }),
    });
    box.className = "modal-message ok";
    box.textContent = "Asked. Someone should be over shortly.";
    helpCooldownUntil = Date.now() + 60000;
    // With an IT contact set it stays open, so they can be called as well.
    if (!itContact) setTimeout(() => { $("helpModal").hidden = true; }, 1300);
    startHelpCooldown();
  } catch (err) {
    box.className = "modal-message error";
    box.textContent = err.message;
  } finally {
    button.disabled = false;
  }
}

function startHelpCooldown() {
  const button = $("helpBtn");
  const tick = () => {
    const secondsLeft = Math.ceil((helpCooldownUntil - Date.now()) / 1000);
    if (secondsLeft <= 0) {
      button.disabled = false;
      button.querySelector(".help-long").textContent = "Need help?";
      button.querySelector(".help-short").textContent = "Help";
      return;
    }
    button.disabled = true;
    button.querySelector(".help-long").textContent = "Asked (" + secondsLeft + "s)";
    button.querySelector(".help-short").textContent = secondsLeft + "s";
    setTimeout(tick, 1000);
  };
  tick();
}

// --- the shared queue --------------------------------------------------------

// Starts with the brand's own two colours (desktop/lib/brand.js), then
// fills out with others that read clearly against them, so a queue list
// never looks like it belongs to a different product.
const QUEUE_COLORS = ["#1E6FBF", "#21A67B", "#7c3aed", "#db2777", "#4f46e5", "#0891b2", "#b45309"];

function colorForPrinter(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return QUEUE_COLORS[hash % QUEUE_COLORS.length];
}

// The website's own words for a job's state, as people should read them.
const STATUS_LABELS = {
  queued: "Waiting",
  sent: "Sending",
  accepted: "Sending",
  downloading: "Sending",
  printing: "Printing",
  retrying: "Trying another printer",
  done: "Printed",
  failed: "Didn't print",
  cancelled: "Cancelled",
};

function formatEta(seconds) {
  if (seconds === null || seconds === undefined) return "until the printer is back on";
  if (seconds < 60) return "any moment";
  const minutes = Math.round(seconds / 60);
  return "about " + minutes + (minutes === 1 ? " minute" : " minutes");
}

async function loadQueue() {
  renderQueue(await api("/api/queue"));
}

// Finished jobs drop out of the queue. If one of yours dropped out because
// it failed, say so and why - otherwise it would just silently disappear.
let myActiveJobIds = null; // null until the first queue arrives

function noticeMyFinishedJobs(list) {
  const nowMine = new Set(list.filter((job) => job.isMine).map((job) => job.id));
  const gone = myActiveJobIds ? [...myActiveJobIds].filter((id) => !nowMine.has(id)) : [];
  myActiveJobIds = nowMine;
  if (!gone.length) return;

  api("/api/my-jobs")
    .then((mine) => {
      // Failed jobs, and cancelled ones that may still come out (their message says so).
      const failed = mine.filter((job) => gone.includes(job.id) &&
        (job.status === "failed" || (job.status === "cancelled" && job.statusMessage && job.statusMessage !== "Cancelled.")));
      if (!failed.length) return;
      setPageMessage(
        failed
          .map((job) => job.status === "cancelled"
            ? job.fileName + ": " + job.statusMessage
            : "Didn't print: " + job.fileName + " - " + (job.statusMessage || "the printer reported a problem."))
          .join(" / "),
        "error"
      );
      pageMessageTimer = setTimeout(() => setPageMessage(null), 30000);
    })
    .catch(() => {});
}

function renderQueue(list) {
  noticeMyFinishedJobs(list);
  const body = $("queueTable").querySelector("tbody");
  body.innerHTML = "";

  for (const job of list) {
    const tr = document.createElement("tr");
    if (job.isMine) tr.className = "mine";

    const posCell = document.createElement("td");
    posCell.textContent = String(job.position);
    tr.appendChild(posCell);

    const whoCell = document.createElement("td");
    whoCell.innerHTML = job.isMine
      ? '<span class="you-tag">You</span>'
      : escapeHtml(job.label || "Someone");
    tr.appendChild(whoCell);

    const printerCell = document.createElement("td");
    printerCell.innerHTML =
      '<span class="printer-tag" style="background:' + colorForPrinter(job.printerName) + '"></span>' +
      escapeHtml(job.printerName) +
      (job.printerOnline ? "" : ' <span class="offline-note">(off)</span>') +
      (job.printerProblem ? '<div class="pproblem">' + escapeHtml(job.printerProblem) + "</div>" : "");
    tr.appendChild(printerCell);

    // Your own jobs show the file name and, under it, what is happening to
    // it ("Waiting for ... to come online", "trying ... instead"); everyone
    // else's show only the rough wait.
    const statusCell = document.createElement("td");
    const fileLine = job.isMine && job.fileName ? '<div class="hint job-file">' + escapeHtml(job.fileName) + "</div>" : "";
    const detail = (job.isMine && job.statusMessage) || formatEta(job.etaSeconds);
    statusCell.innerHTML =
      '<span class="status ' + escapeHtml(job.status) + '">' + escapeHtml(STATUS_LABELS[job.status] || job.status) + "</span>" +
      fileLine +
      '<div class="hint">' + escapeHtml(detail) + "</div>";
    tr.appendChild(statusCell);

    const actions = document.createElement("td");
    if (job.isMine && job.status === "queued") {
      const cancel = document.createElement("button");
      cancel.className = "danger";
      cancel.textContent = "Cancel";
      cancel.onclick = async () => {
        cancel.disabled = true;
        try {
          await api("/api/jobs/" + job.id + "/cancel", { method: "POST" });
          // Normally the live updates remove the row; this also covers a
          // page whose live connection has dropped.
          loadQueue().catch(() => {});
        } catch (err) {
          setPageMessage(err.message, "warn");
          cancel.disabled = false;
          loadQueue().catch(() => {});
        }
      };
      actions.appendChild(cancel);
    }
    tr.appendChild(actions);

    body.appendChild(tr);
  }

  $("queueHint").textContent = list.length ? "" : "Nothing printing right now.";
}

// --- help alerts, shown to everyone ------------------------------------------

const openAlerts = new Map();

function showAlertBanner(alert, quiet) {
  if (openAlerts.has(alert.id)) return;

  const el = document.createElement("div");
  el.className = "alert-banner";
  el.innerHTML =
    '<div class="alert-banner-text"><strong>' + escapeHtml(alert.label || "Someone") +
    "</strong> needs help at a printer" +
    (alert.message ? '<div class="hint">' + escapeHtml(alert.message) + "</div>" : "") +
    "</div>";

  const done = document.createElement("button");
  done.className = "secondary";
  done.textContent = "I've got it";
  done.onclick = async () => {
    done.disabled = true;
    try {
      await api("/api/help/" + alert.id + "/resolve", { method: "POST" });
    } catch (err) {
      /* already handled by someone else - clearing it either way */
    }
    removeAlertBanner(alert.id);
  };
  el.appendChild(done);

  $("alertBanners").appendChild(el);
  openAlerts.set(alert.id, el);
  if (!quiet) playAlertSound();
}

function removeAlertBanner(id) {
  const el = openAlerts.get(id);
  if (el) {
    el.remove();
    openAlerts.delete(id);
  }
}

let audioContext = null;

function playAlertSound() {
  try {
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    const ctx = audioContext;
    if (ctx.state === "suspended") ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch (err) {
    /* browsers block audio until the page has been clicked - not worth chasing */
  }
}

// --- live updates -------------------------------------------------------------

let liveUpdatesBroken = false;

function rememberAddressesFromWhere(where) {
  api("/api/office-printing").then((about) => {
    rememberAddresses(Object.assign({}, where, { id: about.id || "" }));
  }).catch(() => rememberAddresses(where));
}

function listenForLiveUpdates() {
  const source = new EventSource("/api/stream");
  let wasBroken = false;
  let brokenSince = 0;

  source.onopen = () => {
    liveUpdatesBroken = false;
    if (!wasBroken) return;
    wasBroken = false;
    setPageMessage(null);
    loadQueue().catch(() => {});
    loadPrinters().catch(() => {});
    api("/api/it-contact").then((r) => setItContact(r.contact)).catch(() => {});
    // Calls for help answered or made while the connection was down.
    api("/api/help").then((list) => {
      const open = new Set(list.map((a) => a.id));
      for (const id of [...openAlerts.keys()]) if (!open.has(id)) removeAlertBanner(id);
      for (const alert of list) showAlertBanner(alert, true);
    }).catch(() => {});
  };

  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED) {
      // A browser gives up for good on an error such as 404 - which is what
      // happens when another device has taken over the main computer's old address.
      liveUpdatesBroken = true;
      const standby = knownAddresses().standby;
      setPageMessage("Lost the connection to the printing website. Press \"Refresh address\" (top of the page) to look for the main computer again." +
        (standby ? " If it is broken, the standby computer (" + standby + ") can take over." : ""), "error");
      offerIt();
      return;
    }
    if (!wasBroken) brokenSince = Date.now();
    wasBroken = true;
    // After a minute it isn't just a blip: say who can take over.
    const standby = knownAddresses().standby;
    setPageMessage("Reconnecting..." + (standby && Date.now() - brokenSince > 60000
      ? " If the main computer is broken, the standby computer (" + standby + ") can take over. Then press \"Refresh address\"."
      : ""), "warn");
    offerIt();
  };

  source.addEventListener("it-contact", (event) => {
    try { setItContact(JSON.parse(event.data).contact); renderPrinterProblems(); } catch (err) { /* ignore */ }
  });

  source.addEventListener("queue", (event) => {
    try { renderQueue(JSON.parse(event.data)); } catch (err) { /* ignore */ }
    checkFlips(); // some front sides may just have finished
  });

  source.addEventListener("help", (event) => {
    try { showAlertBanner(JSON.parse(event.data)); } catch (err) { /* ignore */ }
  });

  source.addEventListener("help-resolved", (event) => {
    try { removeAlertBanner(JSON.parse(event.data).id); } catch (err) { /* ignore */ }
  });
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Dialogs: focus moves in when one opens, the page behind can't be tabbed to,
// and focus returns to what opened it when it closes.
(function watchDialogs() {
  const overlays = [...document.querySelectorAll(".modal-overlay")];
  const behind = [document.querySelector("header"), document.querySelector("main"), $("langPick"), $("alertBanners"), $("printerProblems")].filter(Boolean);
  const openers = new Map();
  const sync = () => {
    const visible = overlays.filter((o) => !o.hidden);
    let topOverlay = null;
    let topZ = -1;
    for (const o of visible) {
      const z = Number(getComputedStyle(o).zIndex) || 0;
      if (z >= topZ) { topZ = z; topOverlay = o; }
    }
    const anyOpen = visible.length > 0;
    for (const el of behind) el.inert = anyOpen;
    for (const o of overlays) o.inert = anyOpen && o !== topOverlay;
  };
  for (const overlay of overlays) {
    new MutationObserver(() => {
      if (!overlay.hidden) {
        if (!openers.has(overlay)) openers.set(overlay, document.activeElement);
        sync();
        if (!overlay.contains(document.activeElement)) {
          const first = overlay.querySelector("input:not([type=hidden]):not([disabled]), textarea, select, button:not([disabled])");
          if (first) first.focus();
        }
      } else {
        sync();
        const opener = openers.get(overlay);
        openers.delete(overlay);
        if (opener && opener.isConnected && typeof opener.focus === "function") opener.focus();
      }
    }).observe(overlay, { attributes: true, attributeFilter: ["hidden"] });
  }
  sync();
})();
