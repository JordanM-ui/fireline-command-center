# Fire/EMS Command Center

A multi-panel wall dashboard for command staff. Each panel shows a web application (CAD, roster, analytics, weather) or a built-in demo feed. Everything is stored on the device it runs on: there are no accounts and no server.

## Run it in a browser

```
npm install
npm run dev
```

Open http://localhost:8080. In a normal browser, sites that forbid embedding (most enterprise apps) will not load inside a panel.

## Run it as a desktop app

The desktop app shows any site in a panel, including ones that forbid embedding.

```
npm install
npm run desktop
```

- `npm run desktop` builds the dashboard and opens it in its own window. The first run downloads the desktop runtime (about 100 MB).
- `npm run desktop -- --kiosk` opens full screen with no window frame, for wall monitors.
- `npm run desktop:dev` opens the window on the dev server, for working on the code (run `npm run dev` first).
- `npm run desktop:package` creates a double-clickable app folder in `.output/desktop` for the computer it is run on. Copy that folder to another computer of the same kind; nothing else needs installing there.

The packaged app is unsigned, so Windows shows an "unknown publisher" warning the first time (More info, then Run anyway).

## Using the dashboard

- **Source** button on a panel: pick a saved application, paste a new link, or pick a demo feed.
- **Settings** (gear, top right): the list of saved applications. "Send to panel…" puts one on screen.
- **Edit Layout**: rename panels, swap their positions, add panels. Drag the dividers to resize.
- **Export / Import JSON** in Settings moves a setup to another computer. The browser version and the desktop app keep separate setups.

## Where things are

- `src/components/command/` the dashboard, panels, demo feeds and settings
- `src/lib/dashboard-config.ts` saved settings and their rules
- `electron/` the desktop shell
