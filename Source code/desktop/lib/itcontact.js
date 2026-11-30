// This computer's copy of the office's IT contact. It is set on the main
// computer (Printers & setup) and kept here too, so the Check page and the
// "wasn't printed" page can show it while the main computer is down.

const path = require("path");
const http = require("http");
const P = require("./paths");
const rules = require("../../server/public/itcontact");

const FILE = () => path.join(P.OUTBOX_DIR, "it-contact.json");

// The saved copy, checked again on the way out.
function cached() {
  try {
    return rules.clean(P.readJson(FILE()));
  } catch (err) {
    return null;
  }
}

function ask(base) {
  return new Promise((resolve) => {
    let request;
    try {
      request = http.get(base + "/api/it-contact", { timeout: 3000 }, (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (c) => { text += c; if (text.length > 10000) request.destroy(); });
        response.on("end", () => {
          try { resolve(response.statusCode === 200 ? JSON.parse(text) : null); } catch (err) { resolve(null); }
        });
        response.on("close", () => resolve(null));
        response.on("error", () => resolve(null));
      });
    } catch (err) {
      resolve(null);
      return;
    }
    request.on("timeout", () => request.destroy());
    request.on("error", () => resolve(null));
  });
}

// Brings the copy up to date from the website at `base` and returns it. A
// website that can't be reached (or is an older version) leaves it alone.
async function refresh(base) {
  const answer = base ? await ask(base) : null;
  if (answer && typeof answer === "object" && "contact" in answer) {
    try {
      const contact = rules.clean(answer.contact);
      if (!contact) P.removeJson(FILE());
      else if (JSON.stringify(contact) !== JSON.stringify(cached())) {
        P.ensureDirs();
        P.writeJson(FILE(), contact);
      }
    } catch (err) {
      /* unusable, or not writable by this account: the old copy stands */
    }
  }
  return cached();
}

// Once a minute, for as long as the printouts part runs.
function keepFresh(findWebsite) {
  const tick = () => findWebsite(false).then(refresh).catch(() => {});
  setTimeout(tick, 5000);
  return setInterval(tick, 60 * 1000);
}

// The four boxes of a Setup program, checked by the same rules as the website.
// Throws a message for the person typing.
function typed(choices) {
  return rules.clean({ name: choices.itname, phone: choices.itphone, whatsapp: choices.itwhatsapp, email: choices.itemail });
}

const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `.it { border:1px solid var(--line); border-radius:12px; padding:14px 18px; margin:16px 0; background:var(--card); overflow-wrap:anywhere; }
.it h2 { font-size:16px; margin:0 0 2px; } .it p { margin:2px 0 10px; color:var(--soft); font-size:15px; }
.it a { display:inline-block; margin:0 8px 6px 0; padding:9px 18px; border:1px solid var(--line); border-radius:9px; color:inherit; text-decoration:none; font-weight:600; }`;

// The "Contact IT" box for a page, with the message already typed into the
// WhatsApp and email links. Nothing set: nothing shown.
function block(contact, message, note) {
  if (!contact) return "";
  const who = [contact.phone && "Phone " + contact.phone,
    contact.whatsapp && contact.whatsapp !== contact.phone && "WhatsApp " + contact.whatsapp, contact.email].filter(Boolean);
  return `<div class="it"><h2>Contact IT${contact.name ? ": " + esc(contact.name) : ""}</h2><p>${who.map(esc).join(" &middot; ")}</p>
<div>${rules.links(contact, message).map((l) => `<a href="${esc(l.href)}"${l.kind === "whatsapp" ? ' target="_blank" rel="noopener"' : ""}>${l.label}</a>`).join("")}</div>${note ? `<p>${esc(note)}</p>` : ""}</div>`;
}

module.exports = { cached, refresh, keepFresh, typed, block, CSS, FILE };
