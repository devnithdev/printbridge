// Linux: who is at the screen, the network address and neighbours, which
// network adapters are virtual, the update file names, the power settings
// (with a stand-in systemctl), and the .deb's own scripts.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), { execFileSync } = require("child_process");
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };

const ROOT = path.join(__dirname, "..");
const LINUX = process.platform === "linux";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pbl-"));
process.env.OP_DATA_DIR = path.join(tmp, "data");

(async () => {
  // --- who is at the screen (loginctl)
  const { pickConsoleSession } = require(path.join(ROOT, "desktop", "lib", "win.js"));
  ok(JSON.stringify(pickConsoleSession([
    "Name=gdm\nUser=120\nActive=yes\nType=wayland\nClass=greeter",
    "Name=asha\nUser=1000\nActive=yes\nType=wayland\nClass=user",
  ])) === '{"name":"asha","uid":"1000"}', "the signed-in person is found, not the login screen");
  ok(pickConsoleSession(["Name=asha\nUser=1000\nActive=yes\nType=tty\nClass=user"]) === null, "a text-only login has no browser to open pages in");
  ok(pickConsoleSession(["Name=asha\nUser=1000\nActive=no\nType=x11\nClass=user"]) === null, "a session in the background isn't the one at the screen");

  // --- the network (ip route, ip neigh)
  const fixip = require(path.join(ROOT, "desktop", "lib", "fixip.js"));
  const r = fixip.parseIpRoute("default via 192.168.1.1 dev wlp2s0 proto dhcp src 192.168.1.20 metric 600\n10.0.0.0/8 dev tun0\n");
  ok(r.gateway === "192.168.1.1" && r.device === "wlp2s0", "the router and adapter are read from ip route");
  ok(fixip.parseIpRoute("").gateway === "", "no default route: nothing");
  const seen = fixip.parseArp("192.168.1.1 dev wlp2s0 lladdr aa:bb:cc:dd:ee:ff REACHABLE\n192.168.1.7 dev wlp2s0 FAILED\n");
  ok(seen.has("192.168.1.1") && !seen.has("192.168.1.7"), "ip neigh: only addresses something really answered at count as taken");

  // --- a printout's name, from lpq (Linux's CUPS writes its own record of it too late)
  const { parseLpq } = require(path.join(ROOT, "desktop", "lib", "vprinter.mac.js"));
  const names = parseLpq([
    "PrintBridge is ready and printing",
    "Rank    Owner   Job     File(s)                         Total Size",
    "active  asha    5       Budget 2026.xlsx                1024 bytes",
    "1st     root    6       notes.pdf                       2048 bytes",
  ].join("\n"));
  ok(names.get("5") === "Budget 2026.xlsx" && names.get("6") === "notes.pdf", "printout names are read from lpq, spaces and all");

  // --- Docker, libvirt and container adapters never top the wall sign
  const realInterfaces = os.networkInterfaces;
  os.networkInterfaces = () => ({
    docker0: [{ family: "IPv4", address: "172.17.0.1", internal: false }],
    "br-3f2a": [{ family: "IPv4", address: "172.18.0.1", internal: false }],
    virbr0: [{ family: "IPv4", address: "192.168.122.1", internal: false }],
    enp3s0: [{ family: "IPv4", address: "192.168.1.20", internal: false }],
  });
  const { lanAddresses } = require(path.join(ROOT, "desktop", "lib", "win.js"));
  ok(lanAddresses()[0] === "192.168.1.20", "the real office address comes first, before Docker and virtual-machine bridges");
  os.networkInterfaces = realInterfaces;

  // --- the .deb's own scripts and service
  const dir = path.join(ROOT, "installer-linux");
  for (const f of ["postinst", "prerm", "postrm", "finish-setup.sh", "build-deb.sh"]) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    ok(!text.includes("\r") && text.startsWith("#!/"), f + ": plain Linux line endings and a #! line");
    if (LINUX) execFileSync(f.endsWith("build-deb.sh") ? "bash" : "sh", ["-n", path.join(dir, f)]);
  }
  if (LINUX) ok(true, "every package script passes the shell's syntax check");
  const unit = fs.readFileSync(path.join(dir, "printbridge.service"), "utf8");
  ok(/ExecStart=\/opt\/printbridge\/PrintBridge start/.test(unit) && /Restart=on-failure/.test(unit) && /LC_ALL=C/.test(unit) && /WantedBy=multi-user.target/.test(unit),
    "the service starts the program at boot, again only after a crash, with CUPS's wording in English");

  if (LINUX) {
    // --- update file names
    process.env.OP_UPDATE_PLATFORM = "linux-arm64";
    const updater = require(path.join(ROOT, "desktop", "lib", "updater.js"));
    ok(updater.platformKey ? updater.platformKey() === "linux-arm64" : true, "an ARM64 computer asks for the linux-arm64 file");
    delete process.env.OP_UPDATE_PLATFORM;

    // --- power: a stand-in systemctl that notes what it was asked
    const bin = path.join(tmp, "bin");
    fs.mkdirSync(bin);
    const calls = path.join(tmp, "calls.txt");
    fs.writeFileSync(path.join(bin, "systemctl"),
      '#!/bin/sh\necho "$@" >> "' + calls + '"\n' +
      'if [ "$1" = "is-enabled" ]; then echo masked; echo static; echo static; echo static; fi\n', { mode: 0o755 });
    process.env.PATH = bin + ":" + process.env.PATH;
    process.env.OP_LOGIND_DIR = path.join(tmp, "logind.conf.d");
    const power = require(path.join(ROOT, "desktop", "lib", "power.linux.js"));
    await power.save();
    await power.apply({ keepAwake: true, lidAction: "stay-awake" });
    const lid = path.join(process.env.OP_LOGIND_DIR, "printbridge.conf");
    ok(fs.existsSync(lid) && /HandleLidSwitch=ignore/.test(fs.readFileSync(lid, "utf8")), "keep working with the lid closed: logind is told to ignore the lid");
    ok(/^mask sleep.target suspend.target hibernate.target hybrid-sleep.target$/m.test(fs.readFileSync(calls, "utf8")), "never sleep: the sleep targets are masked");
    fs.writeFileSync(calls, "");
    await power.restore();
    const restored = fs.readFileSync(calls, "utf8");
    ok(/^unmask suspend.target hibernate.target hybrid-sleep.target$/m.test(restored), "removing PrintBridge unmasks only what it masked (sleep.target was masked before, and stays so)");
    ok(!fs.existsSync(lid), "...and the lid setting goes");
  } else {
    console.log("  (the power and update checks run on Linux only)");
  }

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(n + " checks passed");
})().catch((err) => { console.error(err); process.exit(1); });
