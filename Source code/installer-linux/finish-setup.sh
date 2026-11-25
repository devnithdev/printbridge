#!/bin/sh
# Sets this computer up after a first install (started by postinst, as root):
# the setup page for the person at the screen, waiting for them to finish it,
# or the recommended settings if nobody is there - then starts PrintBridge.
#   --no-wizard   the choices were made already (a silent install)
APP=/opt/printbridge/PrintBridge
DATA=/var/lib/printbridge

if [ "$1" != "--no-wizard" ]; then
  "$APP" finish-install || echo "PrintBridge: setting this computer up ran into a problem - finish it later with \"Reconfigure PrintBridge\"."
fi

# The main computer must be reachable by everyone's phones and computers.
# Only when Ubuntu's firewall (ufw) is switched on, which it isn't unless someone did.
if grep -q '"role": *"main"' "$DATA/settings.json" 2>/dev/null && command -v ufw >/dev/null 2>&1 \
  && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow 3000/tcp comment "PrintBridge printing page" >/dev/null 2>&1 || true
  ufw allow 39276/udp comment "PrintBridge: finding the main computer" >/dev/null 2>&1 || true
  touch "$DATA/ufw-opened"
fi

# The person may have chosen "Close without starting" on the setup page.
CHOICE="$DATA/start-choice.txt"
if [ -f "$CHOICE" ] && [ "$(cat "$CHOICE" 2>/dev/null)" = "later" ]; then
  rm -f "$CHOICE"
  echo "PrintBridge: set up, not started (as chosen). It starts by itself when this computer next starts."
  exit 0
fi
rm -f "$CHOICE"
systemctl restart printbridge.service
echo "PrintBridge: started."
