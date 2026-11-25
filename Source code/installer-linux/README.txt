PrintBridge for Linux - print from any phone or computer to any printer in the office.

INSTALLING
  sudo apt install ./PrintBridge-linux-x64.deb      (Intel / AMD computers)
  sudo apt install ./PrintBridge-linux-arm64.deb    (Raspberry Pi 4/5 and other ARM64)
The setup page then opens in the browser: choose what this computer does
(the main computer, a computer that shares printers, or one that only prints).
Works on Ubuntu, Debian, Linux Mint, Pop!_OS, Zorin and Raspberry Pi OS.

IN THE APP MENU
  PrintBridge                Opens the printing page in your browser.
  Check PrintBridge          Says whether everything on this computer is working.
  Update PrintBridge now     Looks for a new version now (new versions install by themselves anyway).
  Restart PrintBridge        Stops and starts PrintBridge (asks for an administrator password).
  Reconfigure PrintBridge    Changes what this computer does, its name, or its power settings.

PRINTING FROM PROGRAMS
Choose the printer "PrintBridge" in any program's Print window (LibreOffice,
Firefox, a PDF viewer...). The printing page opens with a preview: pick an
office printer and press Print.

SHARING A PRINTER
Add the printer to this computer first (Settings, then Printers). It then
appears on the printing page within a few minutes.

GOOD TO KNOW
- PrintBridge runs in the background (the "printbridge" service), starting
  with the computer even when nobody is signed in.
- Settings and logs:   /var/lib/printbridge
- The program:         /opt/printbridge
- Word, Excel and PowerPoint files need LibreOffice:
    sudo apt install libreoffice-writer libreoffice-calc libreoffice-impress

REMOVING
  sudo apt remove printbridge    removes it, keeps this computer's settings
  sudo apt purge printbridge     removes it and its settings

PrintBridge - by @devnithdev - https://devnithdev.github.io/printbridge-updates/
