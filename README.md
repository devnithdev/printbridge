<div align="center">

<img src="Source%20code/installer/guide-img/printbridge-badge.png" alt="PrintBridge" width="280">

### Print from any phone or computer to any printer in the office.

One main computer runs the printing page, computers with printers share them, and everyone else prints from a browser or the **PrintBridge** virtual printer. No app to install on phones, no accounts. ☕ by [@devnithdev](https://github.com/devnithdev).

<br>

[![Download PrintBridge](https://img.shields.io/badge/%E2%AC%87%20Download%20PrintBridge-Download%20Page-1E6FBF?style=for-the-badge)](https://devnithdev.github.io/printbridge-updates/)
[![Windows Installer](https://img.shields.io/badge/Windows-PrintBridgeSetup.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/devnithdev/printbridge/releases/latest/download/PrintBridgeSetup.exe)
[![Mac Installer](https://img.shields.io/badge/macOS-PrintBridge.pkg-21A67B?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/devnithdev/printbridge/releases/latest/download/PrintBridge.pkg)
[![Linux Package](https://img.shields.io/badge/Linux-.deb-E95420?style=for-the-badge&logo=linux&logoColor=white)](https://github.com/devnithdev/printbridge/releases/latest/download/PrintBridge-linux-x64.deb)

</div>

---

## Screenshots

| **Print from any phone or browser** | **Pick a printer: maker, kind, colour** |
| :---: | :---: |
| <img src="Source%20code/installer/guide-img/screen-home.png" alt="PrintBridge home screen" width="300"> | <img src="Source%20code/installer/guide-img/screen-printers.png" alt="Printer cards showing maker, kind and colour" width="300"> |
| **Live print queue** | **Printable wall QR sign** |
| <img src="Source%20code/installer/guide-img/screen-queue.png" alt="Live print queue" width="300"> | <img src="Source%20code/installer/proposal-img/f-poster.png" alt="Wall QR sign for phones" width="360"> |
| **Simple role-based setup** | **Built-in status check** |
| <img src="Source%20code/installer/guide-img/role-main.png" alt="Setup installer role picker" width="420"> | <img src="Source%20code/installer/guide-img/check.png" alt="Check PrintBridge status page" width="420"> |

---

## Highlights

* **Zero-install mobile printing**: Scan a QR code on the office wall and print directly from Safari, Chrome, or any mobile browser on iPhone, iPad, and Android. No apps or accounts needed.
* **Google Cloud Print alternative**: Keeps all printing local to your office Wi-Fi network. No cloud subscriptions, external accounts, or documents leaving your building.
* **Cross-platform**: Seamlessly connects Windows 10/11, macOS (Apple Silicon & Intel) and Linux (Ubuntu, Debian, Mint, Raspberry Pi OS; Intel/AMD and ARM64) machines across the local network.
* **Print from desktop apps**: Includes a native **PrintBridge** virtual printer so you can print directly from Microsoft Office, Acrobat, or any software.
* **Smart print preview & queue**: Page-by-page visual preview, printer cards that show the maker, kind (inkjet, laser, dot matrix, receipt) and colour or black & white, and live queue tracking. A print goes only to the printer you chose.
* **A bucket for later**: Add files to your own bucket and print them all together when you are ready. The queue goes by the moment you press Print, not by when a file was added. Anything held more than an hour is thrown away.
* **Time to change your mind**: After Print there are 7 seconds to Cancel, Edit or press Print now.
* **Both sides, with or without a duplex unit**: Each printer card says whether it prints both sides by itself, by hand or one side only. For a printer that can't turn the paper over, PrintBridge prints the fronts, shows how to turn the stack, then prints the backs.
* **Out of order**: Mark a broken printer on Printers & setup. It stays on the print page, greyed out, and nothing is sent to it until it is marked working again.
* **Optional back-up printer**: Tick it and, if your printer is off or fails, the job moves to a printer of the same kind. Inkjet and laser stand in for each other only with a second tick; dot matrix and receipt printers only use their own kind. Off by default.
* **Your language**: A language picker on the printing page, with Sinhala and Tamil first and every other Google Translate language after them.
* **A 3-minute video guide** in [English](https://youtu.be/Cx2plyjPf7w), [Sinhala](https://youtu.be/sP1R5dWC5Hw) and [Tamil](https://youtu.be/5sw9WdwODrY): installing on Windows and Mac, printing from a phone, from the page and from Excel. A short video shows just printing from a phone, in [English](https://youtu.be/R-5XXXhX6Mg), [Sinhala](https://youtu.be/oU3_QhFajBc) and [Tamil](https://youtu.be/4WxqC4cTjJE).
* **Self-healing**: Resumes automatically after power cuts, automatically rediscovers network addresses, and checks for signed updates every hour, installing them only when nothing is printing.

---

## Download

Get the ready-to-run installer for Windows, Mac or Linux from the **[Download Page](https://devnithdev.github.io/printbridge-updates/)** or **[Latest Release](https://github.com/devnithdev/printbridge/releases/latest)**:

| File | For |
|---|---|
| **[`PrintBridgeSetup.exe`](https://github.com/devnithdev/printbridge/releases/latest/download/PrintBridgeSetup.exe)** | Windows 10 and 11 (64-bit). If SmartScreen appears: *More info → Run anyway*. |
| **[`PrintBridge-linux-x64.deb`](https://github.com/devnithdev/printbridge/releases/latest/download/PrintBridge-linux-x64.deb)** | Linux on Intel/AMD: Ubuntu, Debian, Linux Mint, Pop!_OS, Zorin. Install with `sudo apt install ./PrintBridge-linux-x64.deb`. |
| **[`PrintBridge-linux-arm64.deb`](https://github.com/devnithdev/printbridge/releases/latest/download/PrintBridge-linux-arm64.deb)** | Linux on ARM64: Raspberry Pi 4/5 (Raspberry Pi OS 64-bit) and other ARM boards. |
| **[`PrintBridge.pkg`](https://github.com/devnithdev/printbridge/releases/latest/download/PrintBridge.pkg)** | Macs (Apple Silicon and Intel). If macOS says it can't be opened: *System Settings → Privacy & Security → Open Anyway*. |

Install the **main computer** first, then the **computers with printers**, then the ones that only print.

---

## What's here

| Folder / File | What it does |
|---|---|
| `Source code/server` | The printing website and queue (runs on the main computer) |
| `Source code/agent` | Printer sharing and print job execution |
| `Source code/desktop` | The single background program installed on every computer: supervisor, Check page, Mac setup wizard, automatic updates (`lib/updater.js`), and fixed IP setup (`lib/fixip.js`) |
| `Source code/installer` | Windows Setup installer (NSIS) |
| `Source code/installer-mac` | macOS `.pkg` and `.dmg` installer scripts |
| `Source code/installer-linux` | Linux `.deb` package: build script, systemd service, install and remove scripts, app-menu items |
| `Source code/relay` | Optional Cloudflare Worker drop page for remote printing ("Printing from anywhere") |
| `Source code/release/publish-update.js` | Key generation, version bumping, release signing, and publishing |
| `Source code/tests` | Automated test suites (`t1-durable.js` through `t23-linux.js`, no t7) |
| `BUILD-ALL.command` | Builds both the Windows and Mac installers from start to finish on a Mac (the Linux packages are built on GitHub, or with `installer-linux/build-deb.sh` on Linux) |
| `PUBLISH-UPDATE.command` | Signs the release manifest and publishes an automatic update |

---

## Running the tests

Requires Node.js (v18 or newer):

```bash
cd "Source code/server" && npm install
cd "../agent" && npm install
cd "../tests"
node t1-durable.js
node t3-store.js
node t10-updates.js
node t11-fixip.js
node t12-remote.js
node t13-upload-retry.js
node t14-preview-files.js
node t15-page-view.js
node t16-other-printer.js
node t17-update-now.js
node t18-bad-messages.js
node t19-dialogs.js
node t20-printer-settings.js
node t21-bucket-expiry.js
node t22-both-sides.js
node t23-linux.js
```

`tests/README.md` lists every test, including t2, t4, t5, t6, t8 and t9, which look for other computers on the network or take longer, and run before bigger changes. CI leaves them out, and t4, t5 and t6 need a real network card. There is no t7.

---

## Building the installers

1. **Bump the version number** (updates all package, server, agent, and installer files):
   ```bash
   cd "Source code/release" && node publish-update.js bump X.Y.Z
   ```
2. **Build**:
   * **On a Mac**: run `./BUILD-ALL.command` (requires Node.js, `makensis` via Homebrew, Xcode Command Line Tools, and Rosetta on Apple Silicon).
   * **On GitHub Actions**: push a version tag (`git tag vX.Y.Z && git push --tags`) or trigger **Actions → Build installers → Run workflow**, then download the installers from the run's Artifacts.
3. **Publish an update**:
   * Run `./PUBLISH-UPDATE.command`. It signs `latest.json` with your private update key (`*.pem` is gitignored and never stored in the repository) and uploads the release to both `printbridge` and `printbridge-updates`. Installed computers verify the signature and SHA-256 fingerprint before installing.

---

## Contributing

Contributions are welcome, and no printer is needed for most of them. Start with a [good first issue](https://github.com/devnithdev/printbridge/labels/good%20first%20issue) or [help wanted](https://github.com/devnithdev/printbridge/labels/help%20wanted), and see [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up, test and send a change.

---

## License

Released under the [MIT License](LICENSE). Third-party components (`SumatraPDF`, `PDF.js`, `QRCode.js`) are included under their respective licenses in `Source code/installer/` and `Source code/server/public/vendor/`.
