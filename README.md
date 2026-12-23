# Fire/EMS Command Center

A multi-panel wall dashboard for command staff. Each panel shows a web application (CAD, roster, analytics, weather) or a built-in demo feed. Settings are stored on the device: there are no Command Center accounts or shared data service. The desktop app serves its files locally on your own computer.

## Run it in a browser

```
npm install
npm run dev
```

Open http://localhost:8080. In a normal browser, sites that forbid embedding (most enterprise apps) will not load inside a panel.

## Run it as a desktop app

The desktop app removes frame-header restrictions from embedded pages. It does not bypass sign-ins, VPN requirements, cookie restrictions, or a site's own embedding checks. Not every external service is guaranteed to work.

```
npm install
npm run desktop
```

### Windows: open it with a double-click

1. Download the latest GitHub ZIP, right-click it, and choose **Extract All**.
2. Open the extracted folder (sometimes there is another folder inside it). Look for `package.json` and `run-desktop.bat` together.
3. With Node.js LTS installed, double-click **run-desktop.bat**. It installs dependencies on first use, builds the dashboard, and opens it. Leave the terminal window open while using the app.
4. If it fails, the window stays open with the error. Share those lines rather than repeating the command.

This is a source-code launcher, not a standalone `.exe`. First-time setup needs internet access and can take several minutes.

### Windows: make a setup wizard for staff (recommended)

1. On the setup computer (Node.js LTS installed), double-click **make-installer.bat**. When it finishes it opens `.output/installer`.
2. Give staff the single file **Command-Center-Setup-1.1.0.exe**. It contains everything; their PC needs no Node.js and no further downloads.
3. The wizard asks who to install for and which folder to use, then adds a Desktop and Start menu shortcut and offers to launch the app.
4. To pin it to the taskbar: start the app, right-click its taskbar icon, choose **Pin to taskbar**. Windows does not let installers do this for you.
5. To remove it: **Settings → Apps → Installed apps → Command Center → Uninstall**, or run **Uninstall Command Center.exe** in the install folder. Saved dashboards are kept unless you delete them yourself.

The installer is unsigned, so Windows SmartScreen may show "Windows protected your PC" (More info → Run anyway). Wizard options live in `electron/installer.json`.

### Windows: make a standalone app folder (no installer)

1. On the setup computer, double-click **package-desktop.bat**. It builds and packages the app, then opens `.output/desktop`.
2. Open the generated folder, such as `Command Center-win32-x64`, and double-click **Command Center.exe**.
3. Copy or ZIP **the entire generated folder**, not just the `.exe`, to another Windows PC of the same architecture. That PC does not need Node.js or a terminal.
4. To put it on the desktop, right-click the `.exe` and choose **Show more options → Send to → Desktop (create shortcut)**. Keep the app folder in place.

These are unsigned app folders, not installers. Windows or agency policy may block them; follow your organization's approved software process. Windows packaging must be tested on Windows.

- `npm run desktop` builds the dashboard and opens it in its own window. The first run downloads the desktop runtime (about 100 MB).
- `npm run desktop -- --kiosk` opens full screen with no window frame, for wall monitors.
- `npm run desktop:dev` opens the window on the dev server, for working on the code (run `npm run dev` first).
- `npm run desktop:package` creates a double-clickable app folder in `.output/desktop` for the computer it is run on. Copy that folder to another computer of the same kind; nothing else needs installing there.

A packaged app may show an unknown-publisher warning because it is unsigned.

## Using the dashboard

- **Source** button on a panel: pick a saved application, paste a new link, or pick a demo feed.
- **Settings** (gear, top right): the list of saved applications. "Send to panel…" puts one on screen.
- **Edit Layout**: rename panels, swap their positions, add panels. Drag the dividers to resize.
- **Export / Import JSON** in Settings moves a setup to another computer. The browser version and the desktop app keep separate setups.

## Where things are

- `src/components/command/` the dashboard, panels, demo feeds and settings
- `src/lib/dashboard-config.ts` saved settings and their rules
- `electron/` the desktop shell
