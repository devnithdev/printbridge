// Copyleft (AGPL section 13): everyone using the website is offered the source code of the version it runs.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), { fork } = require("child_process");
const ROOT = path.join(__dirname, "..");
const { VERSION } = require(path.join(ROOT, "desktop", "lib", "version.js"));
const PORT = 3732, base = "http://127.0.0.1:" + PORT;
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log("  ok -", m); };

(async () => {
  ok(/GNU AFFERO GENERAL PUBLIC LICENSE/.test(fs.readFileSync(path.join(ROOT, "..", "LICENSE"), "utf8")), "LICENSE is the AGPL");
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pbsrc-"));
  const server = fork(path.join(ROOT, "server", "server.js"), [], { silent: true, env: Object.assign({}, process.env, { PORT: String(PORT), PRINT_DATA_DIR: path.join(home, "web"), PRINT_UPLOAD_DIR: path.join(home, "web", "up"), NO_DISCOVERY: "1" }) });
  try {
    let res = null;
    for (let i = 0; i < 300 && !res; i++) res = await fetch(base + "/source", { redirect: "manual" }).catch(() => new Promise((r) => setTimeout(r, 50)));
    ok(res && res.status === 302 && res.headers.get("location").endsWith("/printbridge/tree/v" + VERSION), "/source goes to the source code of version " + VERSION);
    for (const page of ["/", "/manage.html"]) ok((await (await fetch(base + page)).text()).includes('href="/source"'), page + " links to it");
    console.log("All " + n + " checks passed.");
  } finally {
    server.on("exit", () => fs.rmSync(home, { recursive: true, force: true }));
    server.kill();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
