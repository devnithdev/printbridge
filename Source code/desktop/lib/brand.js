// The name and colours people see. Change them here to re-brand.
// (Folder names, the Start-up entry and firewall rules keep the internal
// name "Office Printing" - see paths.js - so re-branding never moves files,
// and Setup can always install itself over an earlier brand as an update -
// see oldsetup.js and vprinter.js for how a previous brand name is cleaned up.)

// The maker's mark shown on every page and in Setup: the devnith cup and
// "by @devnithdev". The same little cup is drawn in the website's pages
// (server/public) and in the installers.
const CUP_SVG =
  '<svg viewBox="0 0 100 100" width="18" height="18" class="cup" aria-hidden="true" style="vertical-align:-4px;margin-right:5px"><linearGradient id="dv-maker" x1="0" y1="0" x2=".36" y2="1"><stop stop-color="#f6ead0"/><stop offset="1" stop-color="#d9b977"/></linearGradient><rect width="100" height="100" rx="23" fill="url(#dv-maker)"/><g transform="translate(50 50) scale(2.1) translate(-25 -22)"><path d="M9 16h24v10a12 12 0 0 1-12 12h0A12 12 0 0 1 9 26z" fill="#fffaf0" stroke="#5a4330" stroke-width="2.4" stroke-linejoin="round"/><path d="M33 20h3a5 5 0 0 1 0 10h-3" fill="none" stroke="#5a4330" stroke-width="2.4" stroke-linecap="round"/><path class="dv-g" d="M8 21h26v2h-1v2h-1v1h-4v-1h-1v-2h-1v-1h-3v1h-1v2h-1v1h-4v-1h-1v-2H9v-2z" fill="#0b0b0d" shape-rendering="crispEdges"/><path d="M15 11c-2-2 2-4 0-6M22 11c-2-2 2-4 0-6M29 11c-2-2 2-4 0-6" fill="none" stroke="#7a5a3a" stroke-width="2" stroke-linecap="round"/></g></svg>';

const HANDLE = "@devnithdev";

module.exports = {
  NAME: "PrintBridge",
  TAGLINE: "Print from any phone or computer to any printer in the office.",
  COMPANY: "Devnith AE",
  MAKER: "Devnith AE",
  // Plain-text form (logs, consoles, file details).
  CREDIT: "by " + HANDLE,
  // For web pages: the drawn cup and the handle.
  CREDIT_HTML: '<span class="maker">' + CUP_SVG + "by " + HANDLE + "</span>",
  HANDLE,
  CUP_SVG,
  PRIMARY: "#1E6FBF",
  PRIMARY_DARK: "#123F73",
  ACCENT: "#21A67B",
};
