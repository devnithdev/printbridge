#!/bin/bash
# Builds the Linux package for the processor of the computer it runs on:
#   dist/PrintBridge-linux-x64.deb     (Intel / AMD)  or
#   dist/PrintBridge-linux-arm64.deb   (ARM64: Raspberry Pi 4/5 and others)
# The same names every version, like PrintBridgeSetup.exe and PrintBridge.pkg,
# so download links keep working; the version is inside the package.
# GitHub builds both (see .github/workflows/build.yml). Needs Node.js, npm and
# dpkg-deb (part of every Debian and Ubuntu). Run from anywhere:
#   ./build-deb.sh
#
# Install it with:   sudo apt install ./PrintBridge-linux-x64.deb
# Remove it with:    sudo apt remove printbridge   (keeps the settings)
#              or:    sudo apt purge printbridge    (removes them too)
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
VERSION="$(node -p "require('$ROOT/desktop/package.json').version")"
case "$(uname -m)" in
  aarch64|arm64) ARCH=arm64; DEB_ARCH=arm64 ;;
  *) ARCH=x64; DEB_ARCH=amd64 ;;
esac

echo "1/2 Building the PrintBridge program for Linux ($ARCH)..."
"$ROOT/desktop/build.sh" --linux --no-windows
BIN="$ROOT/desktop/dist/PrintBridge-linux-$ARCH"
[ -x "$BIN" ] || { echo "The program wasn't built ($BIN is missing)." >&2; exit 1; }

echo "2/2 Making the package..."
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
install -d "$STAGE/DEBIAN" "$STAGE/opt/printbridge" "$STAGE/lib/systemd/system" \
  "$STAGE/usr/share/applications" "$STAGE/usr/share/icons/hicolor/scalable/apps" "$STAGE/usr/share/doc/printbridge"
install -m 755 "$BIN" "$STAGE/opt/printbridge/PrintBridge"
install -m 755 "$HERE/finish-setup.sh" "$STAGE/opt/printbridge/finish-setup.sh"
install -m 644 "$HERE/printbridge.service" "$STAGE/lib/systemd/system/printbridge.service"
install -m 644 "$HERE/printbridge.svg" "$STAGE/usr/share/icons/hicolor/scalable/apps/printbridge.svg"
install -m 644 "$HERE/README.txt" "$STAGE/usr/share/doc/printbridge/README"
install -m 644 "$ROOT/../LICENSE" "$STAGE/usr/share/doc/printbridge/copyright"
for script in postinst prerm postrm; do install -m 755 "$HERE/$script" "$STAGE/DEBIAN/$script"; done

# The app-menu items, the Linux version of the Start menu / Applications folder.
# Restart and Reconfigure change things only an administrator may: pkexec asks for the password.
desktop() { # file, name, comment, command
  cat > "$STAGE/usr/share/applications/$1.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=$2
Comment=$3
Exec=$4
Icon=printbridge
Terminal=false
Categories=Office;Utility;
EOF
}
desktop printbridge-open "PrintBridge" "Open the printing page" "/opt/printbridge/PrintBridge open"
desktop printbridge-check "Check PrintBridge" "See whether everything on this computer is working" "/opt/printbridge/PrintBridge check"
desktop printbridge-update "Update PrintBridge now" "Look for a new version now (they install by themselves anyway)" "/opt/printbridge/PrintBridge update-now"
desktop printbridge-restart "Restart PrintBridge" "Stop and start PrintBridge on this computer" "pkexec /opt/printbridge/PrintBridge restart"
desktop printbridge-reconfigure "Reconfigure PrintBridge" "Change what this computer does, its name, or its power settings" "pkexec sh -c '/opt/printbridge/PrintBridge setup-wizard && /opt/printbridge/PrintBridge restart'"

SIZE="$(du -sk "$STAGE" | cut -f1)"
cat > "$STAGE/DEBIAN/control" <<EOF
Package: printbridge
Version: $VERSION
Architecture: $DEB_ARCH
Maintainer: Devnith <devnithdev@gmail.com>
Installed-Size: $SIZE
Depends: cups, cups-client, cups-bsd
Suggests: zenity, network-manager, libreoffice-writer, libreoffice-calc, libreoffice-impress
Section: utils
Priority: optional
Homepage: https://devnithdev.github.io/printbridge-updates/
Description: Print from any phone or computer to any printer in the office
 PrintBridge lets everyone in an office print from a phone, tablet or
 computer to any office printer, with no app and no accounts. One computer
 runs the printing page, computers with printers share them, and the
 "PrintBridge" printer lets any program print through it. It updates itself
 with signed updates.
EOF

mkdir -p "$HERE/dist"
OUT="$HERE/dist/PrintBridge-linux-$ARCH.deb"
rm -f "$OUT"
dpkg-deb --build --root-owner-group "$STAGE" "$OUT"
echo
echo "Done: $OUT"
