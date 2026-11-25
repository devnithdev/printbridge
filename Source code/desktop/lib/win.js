// Small helpers for talking to Windows: running PowerShell and other
// commands without any window appearing, opening a web page, and finding
// this computer's network addresses.

const os = require("os");
const { execFile, execFileSync, spawn } = require("child_process");
const P = require("./paths");

function run(command, args, options) {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      Object.assign({ timeout: 60000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, options || {}),
      (error, stdout, stderr) => {
        // Some Windows tools answer in UTF-16 when their output is read by
        // another program; for the plain-English text used here, dropping
        // the zero bytes turns that back into ordinary text.
        const clean = (t) => String(t || "").replace(/^\ufeff/, "").replace(/\u0000/g, "");
        resolve({
          ok: !error,
          code: error ? (typeof error.code === "number" ? error.code : -1) : 0,
          stdout: clean(stdout),
          stderr: clean(stderr),
          error,
        });
      }
    );
  });
}

function powershell(script, options) {
  // Without this, PowerShell answers in an older text encoding and names
  // with accents or other alphabets come back garbled.
  const utf8 = "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false; ";
  return run(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", utf8 + script],
    options
  );
}

// PowerShell's ConvertTo-Json gives a bare object for one result and an
// array for several; always hand back an array.
function jsonList(text) {
  try {
    const parsed = JSON.parse(String(text || "").trim() || "[]");
    return Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
  } catch (err) {
    return [];
  }
}

// Linux: the person at the screen is the active graphical login session.
// `blocks` is the output of `loginctl show-session <id> -p ...` for each
// session, one "Key=value" list per session. Kept separate so it can be tested.
function pickConsoleSession(blocks) {
  for (const text of blocks) {
    const v = {};
    for (const line of String(text || "").split(/\r?\n/)) {
      const m = line.match(/^(\w+)=(.*)$/);
      if (m) v[m[1]] = m[2].trim();
    }
    if (v.Active === "yes" && /^(x11|wayland|mir)$/.test(v.Type || "") && (v.Class || "user") === "user" &&
        v.Name && v.Name !== "root" && /^\d+$/.test(v.User || "")) {
      return { name: v.Name, uid: v.User };
    }
  }
  return null;
}

function linuxConsoleUser() {
  try {
    const list = execFileSync("loginctl", ["list-sessions", "--no-legend"], { timeout: 5000 }).toString();
    const ids = list.split(/\r?\n/).map((l) => l.trim().split(/\s+/)[0]).filter((id) => /^[\w-]+$/.test(id || ""));
    const blocks = ids.map((id) => {
      try {
        return execFileSync("loginctl", ["show-session", id, "-p", "Name", "-p", "User", "-p", "Active", "-p", "Type", "-p", "Class"], { timeout: 5000 }).toString();
      } catch (err) {
        return "";
      }
    });
    return pickConsoleSession(blocks);
  } catch (err) {
    return null;
  }
}

// Who is signed in at the screen right now, and their user number.
// macOS: /dev/console belongs to whoever is signed in there; nobody signed in
// leaves it owned by root. Linux: the active graphical session (loginctl).
function consoleUser() {
  if (P.IS_LINUX) return linuxConsoleUser();
  if (!P.IS_MAC) return null;
  try {
    const name = execFileSync("stat", ["-f%Su", "/dev/console"], { timeout: 5000 }).toString().trim();
    if (!name || name === "root") return null;
    const uid = execFileSync("id", ["-u", name], { timeout: 5000 }).toString().trim();
    return /^\d+$/.test(uid) ? { name, uid } : null;
  } catch (err) {
    return null;
  }
}

function openInBrowser(target) {
  try {
    let child;
    if (P.IS_WINDOWS) {
      child = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", target], { detached: true, stdio: "ignore" });
    } else if (P.IS_MAC) {
      // The background program runs as root, with no screen of its own, so
      // opening a page has to be done as the person signed in - otherwise
      // nothing appears at all. `launchctl asuser` puts it in their
      // session, which is what makes their browser come to the front.
      const person = process.getuid && process.getuid() === 0 ? consoleUser() : null;
      child = person
        ? spawn("launchctl", ["asuser", person.uid, "sudo", "-u", person.name, "open", target], { detached: true, stdio: "ignore" })
        : spawn("open", [target], { detached: true, stdio: "ignore" });
    } else {
      // Linux: the background program runs as root with no screen of its own,
      // so the page is opened in the session of the person at the screen
      // (systemd-run --user gives it their display and desktop).
      const person = P.IS_LINUX && process.getuid && process.getuid() === 0 ? consoleUser() : null;
      child = person
        ? spawn("systemd-run", ["--user", "-M", person.name + "@", "--quiet", "--collect", "xdg-open", target], { detached: true, stdio: "ignore" })
        : spawn("xdg-open", [target], { detached: true, stdio: "ignore" });
    }
    child.on("error", () => {});
    child.unref();
  } catch (err) {
    /* nothing more to try */
  }
}

// A message window with one OK button, for the commands people start from
// the Start menu or Applications folder: their console window is minimised
// or closes at once, so printing a line there shows nothing. The text goes in
// through the environment, so no quoting can break it. Resolves when it is
// closed (or at once if no window could be shown).
function showMessage(title, text) {
  const env = Object.assign({}, process.env, { PB_TITLE: title, PB_TEXT: text });
  const wait = 10 * 60 * 1000;
  if (P.IS_WINDOWS) {
    return powershell(
      "Add-Type -AssemblyName System.Windows.Forms; " +
      "$o = New-Object System.Windows.Forms.Form -Property @{TopMost = $true}; " +
      "[void][System.Windows.Forms.MessageBox]::Show($o, $env:PB_TEXT, $env:PB_TITLE, 'OK', 'Information')",
      { env, timeout: wait }
    );
  }
  if (P.IS_MAC) {
    return run(
      "/usr/bin/osascript",
      ["-e", 'display dialog (system attribute "PB_TEXT") with title (system attribute "PB_TITLE") buttons {"OK"} default button 1 with icon note'],
      { env, timeout: wait }
    );
  }
  if (P.IS_LINUX) {
    // zenity shows a proper window (it comes with Ubuntu's desktop); otherwise
    // notify-send a notification; otherwise the line the caller printed is all there is.
    const person = process.getuid && process.getuid() === 0 ? consoleUser() : null;
    const asPerson = (cmd, args) => person
      ? run("systemd-run", ["--user", "-M", person.name + "@", "--quiet", "--collect", "--wait", cmd].concat(args), { timeout: wait })
      : run(cmd, args, { env, timeout: wait });
    return asPerson("zenity", ["--info", "--no-wrap", "--title", title, "--text", text])
      .then((r) => (r.ok ? r : asPerson("notify-send", [title, text])));
  }
  return Promise.resolve({ ok: false });
}

// The addresses other devices can use to reach this computer, best first:
// ordinary office ranges (192.168.x, 10.x, 172.16-31.x) before anything
// else, and virtual adapters (VirtualBox, Hyper-V, WSL, VPNs) last.
function lanAddresses() {
  const out = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const entry of interfaces[name] || []) {
      if (entry.family !== "IPv4" && entry.family !== 4) continue;
      if (entry.internal || entry.address.startsWith("169.254.")) continue;
      // Also Linux's own: Docker (docker0, br-...), libvirt (virbr), LXD, Podman, container links (veth).
      const virtual = /virtual|vethernet|vmware|vbox|wsl|hyper-v|loopback|tailscale|zerotier|vpn|docker|virbr|^br-|veth|lxdbr|podman|cni|flannel/i.test(name);
      const office = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address);
      out.push({ address: entry.address, rank: (virtual ? 2 : 0) + (office ? 0 : 1) });
    }
  }
  return out.sort((a, b) => a.rank - b.rank).map((e) => e.address);
}

// Opens a page made on the spot (the Check page, "wasn't printed"). Usually it
// is saved as a file and opened. On Linux it is served from this computer
// (127.0.0.1) for a couple of minutes instead: Ubuntu's Firefox is a "snap",
// which can't open files in /tmp, and the background program has no home
// folder of its own to put them in. Answers the file or address it used.
function openPage(html, file) {
  if (!P.IS_LINUX) {
    require("fs").writeFileSync(file, html, { flag: "wx" });
    openInBrowser(file);
    return file;
  }
  const http = require("http");
  let served = 0;
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
    // A reload is allowed for a little while; then it is gone.
    if (++served === 1) setTimeout(() => server.close(), 60 * 1000);
  });
  const done = setTimeout(() => server.close(), 2 * 60 * 1000);
  server.on("close", () => clearTimeout(done));
  server.listen(0, "127.0.0.1", () => openInBrowser("http://127.0.0.1:" + server.address().port + "/"));
  return "http://127.0.0.1/";
}

module.exports = { run, powershell, jsonList, openInBrowser, openPage, lanAddresses, consoleUser, showMessage, pickConsoleSession };
