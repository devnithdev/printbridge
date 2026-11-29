// "Contact IT": the office's own computer person. One copy of the rules, used
// by the website, the print page, Printers & setup and the desktop program.
(function (root) {
  var EMAIL = /^[^\s@?&#%<>"',;:\/\\]+@[^\s@?&#%<>"',;:\/\\]+\.[a-z0-9-]{2,}$/i;

  function text(value) {
    return String(value == null ? "" : value).trim();
  }

  function number(value, what) {
    var n = text(value).replace(/[\s().-]/g, "");
    if (n && !/^\+?\d{7,15}$/.test(n)) throw new Error("The " + what + " number should be 7 to 15 digits, for example +94 77 123 4567.");
    return n;
  }

  // The contact as saved, or null when every box is empty. Throws a message
  // meant for the person typing when something in it can't be used.
  function clean(input) {
    input = input || {};
    var contact = {
      name: text(input.name).replace(/\s+/g, " ").slice(0, 60),
      phone: number(input.phone, "phone"),
      whatsapp: number(input.whatsapp, "WhatsApp"),
      email: text(input.email),
    };
    // wa.me only understands numbers that start with the country code.
    if (contact.whatsapp.charAt(0) === "0") throw new Error("Type the WhatsApp number with the country code, for example +94 77 123 4567.");
    if (contact.email && (contact.email.length > 254 || !EMAIL.test(contact.email))) throw new Error("That email address doesn't look right.");
    if (contact.phone || contact.whatsapp || contact.email) return contact;
    if (contact.name) throw new Error("Add a phone number, WhatsApp number or email so people can reach them.");
    return null;
  }

  // The ways to reach a (cleaned) contact, with the message already typed.
  function links(contact, message) {
    var out = [];
    if (!contact) return out;
    var body = String(message || "").slice(0, 900);
    // (A half of an emoji left by that cut can't be put in a link.)
    body = body.replace(/[\uD800-\uDBFF]$/, "");
    if (contact.phone) out.push({ kind: "call", label: "Call", href: "tel:" + contact.phone });
    if (contact.whatsapp) {
      out.push({ kind: "whatsapp", label: "WhatsApp", href: "https://wa.me/" + contact.whatsapp.replace("+", "") + (body ? "?text=" + encodeURIComponent(body) : "") });
    }
    if (contact.email) {
      out.push({ kind: "email", label: "Email", href: "mailto:" + encodeURIComponent(contact.email).replace("%40", "@") +
        "?subject=" + encodeURIComponent("PrintBridge problem") + (body ? "&body=" + encodeURIComponent(body.replace(/\n/g, "\r\n")) : "") });
    }
    return out;
  }

  var api = { clean: clean, links: links };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ItContact = api;
})(this);
