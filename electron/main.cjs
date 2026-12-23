// Desktop shell for the Command Center.
//
//   npm run desktop          build the dashboard and open it as a desktop app (no internet needed for the app itself)
//   npm run desktop:dev      open the desktop window on the running dev server (start `npm run dev` first)
//   npm run desktop:package  produce a double-clickable app in .output/desktop
//   npm run desktop:installer  produce the Windows setup wizard in .output/installer (see installer.json)
//
// Add `-- --kiosk` to open full screen with no window frame (wall monitors).
//
// HOW PANELS SHOW WEBSITES
// Each website panel is its own real browser view (WebContentsView) laid exactly over the
// panel's box in the dashboard. To the website it looks like an ordinary browser tab, so
// sign-ins, site keys, cookies and sites that refuse to be embedded all behave normally.
// This works the same for every site; nothing here is specific to one website.
// The dashboard page tells this file where each box is through preload.cjs ("panel:*" messages).
const { app, BrowserWindow, WebContentsView, dialog, ipcMain, net, session, shell } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Readable, pipeline } = require("node:stream");
const { pathToFileURL } = require("node:url");

const DEV = process.argv.includes("--dev");
const KIOSK = process.argv.includes("--kiosk");
// For a custom dev port, set OCC_DEV_URL; this has no effect on the packaged app.
const DEV_URL = process.env.OCC_DEV_URL || "http://localhost:8080";

// Saved layouts live under this address, so keep productName unchanged across versions.
const PORT = 20000 + ([...app.getName()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 12000);
const HOST = `127.0.0.1:${PORT}`;
// Use the same build detection for source launches and packaged copies.
const { findBuild, buildRoots } = require("./build-paths.cjs");
const roots = buildRoots(__dirname, app.isPackaged);
const build = findBuild(roots);
const SERVER = build?.server;
const CLIENT = build?.client;
// The only address allowed to control site views: the dashboard itself.
const APP_ORIGIN = DEV ? new URL(DEV_URL).origin : `http://${HOST}`;

// Rules for the dashboard page itself (not for the sites in panels): it may only load its own
// files and its fonts, and may not embed or be embedded by anything.
const DASHBOARD_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

async function fileResponse(file, range) {
  const { size } = fs.statSync(file);
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? "") ?? [];
  const start = from ? Number(from) : Math.max(size - Number(to || size), 0);
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  const partial = Boolean(from || to) && start <= end;
  const response = await net.fetch(pathToFileURL(file).href, partial ? { headers: { range: `bytes=${start}-${end}` } } : undefined);
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  const headers = { "content-type": type, "accept-ranges": "bytes", "content-length": String(partial ? end - start + 1 : size) };
  if (partial) headers["content-range"] = `bytes ${start}-${end}/${size}`;
  return new Response(response.body, { status: partial ? 206 : 200, headers });
}

let appServer;
// Serve built files locally; page requests use TanStack's server output (not loadFile).
// If production opens blank, check build/SERVER and the build output before changing this.
async function respond(req) {
  const url = new URL(req.url, `http://${HOST}`);
  const file = path.join(CLIENT, decodeURIComponent(url.pathname));
  if (file.startsWith(CLIENT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return fileResponse(file, req.headers.range);
  }
  if (!SERVER) return fileResponse(path.join(CLIENT, "index.html"));
  appServer ??= (await import(pathToFileURL(SERVER).href)).default;
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) headers.set(name, String(value));
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(url, { method: req.method, headers, body });
  const response = await appServer.fetch(request, {}, { waitUntil() {}, passThroughOnException() {} });
  const responseHeaders = new Headers(response.headers);
  for (const name of ["content-encoding", "content-length", "transfer-encoding"]) responseHeaders.delete(name);
  return new Response(response.body, { status: response.status, headers: responseHeaders });
}

// This server is local-only. Keep the host checks and 127.0.0.1 binding below.
const server = http.createServer(async (req, res) => {
  const site = req.headers["sec-fetch-site"];
  const navigation = req.method === "GET" && req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document";
  if (req.headers.host !== HOST || (site && site !== "same-origin" && site !== "none" && !navigation)) return res.writeHead(403).end();
  try {
    const response = await respond(req);
    const headers = Object.fromEntries(response.headers);
    headers["content-security-policy"] = DASHBOARD_CSP;
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers["set-cookie"] = cookies;
    res.writeHead(response.status, headers);
    if (response.body) pipeline(Readable.fromWeb(response.body), res, () => {});
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end(String(error));
  }
});

// ---------------------------------------------------------------------------------------
// Site views
// ---------------------------------------------------------------------------------------
// All panel sites and their pop-up windows share one saved sign-in store, kept apart from the
// dashboard page. Signing in once in any panel or pop-up signs that site in everywhere.
const PANELS = "persist:panels";
const SITE_PREFS = { partition: PANELS, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false };
const isWeb = (url) => typeof url === "string" && /^https?:\/\//i.test(url);

let win = null;
let allHidden = false;
/** panel id -> { view, startUrl, resuming, visible, zoom } */
const views = new Map();

// Panel sites may not use the camera, microphone, notifications, pointer lock, location or
// attached devices. To allow one, add its name to the right list below.
const ALWAYS_ALLOWED = new Set(["clipboard-sanitized-write"]);
const POPUP_ONLY = new Set(["fullscreen"]);
function lockDownSites() {
  const sites = session.fromPartition(PANELS);
  const inPanel = (contents) => [...views.values()].some((entry) => entry.view.webContents === contents);
  const allowed = (contents, permission) => ALWAYS_ALLOWED.has(permission) || (POPUP_ONLY.has(permission) && Boolean(contents) && !inPanel(contents));
  sites.setPermissionRequestHandler((contents, permission, callback) => callback(allowed(contents, permission)));
  sites.setPermissionCheckHandler((contents, permission) => allowed(contents, permission));
  sites.setDevicePermissionHandler(() => false);
}

function tell(data) {
  if (win && !win.isDestroyed()) win.webContents.send("panel:event", data);
}

function place(entry, bounds) {
  if (bounds) entry.bounds = bounds;
  const b = entry.bounds;
  const show = entry.visible && !allHidden && Boolean(b) && b.width > 0 && b.height > 0;
  if (show) entry.view.setBounds(b);
  entry.view.setVisible(show);
}

function createView(id, startUrl, resumeUrl) {
  const view = new WebContentsView({ webPreferences: SITE_PREFS });
  view.setBackgroundColor("#FFFFFF");
  // resuming: the first load reopens the page the user was last on. If that page no longer
  // works (an expired sign-in link, for example) the panel falls back to its start address.
  const entry = { view, startUrl, resuming: isWeb(resumeUrl) && resumeUrl !== startUrl, visible: false, bounds: null, zoom: 1 };
  const contents = view.webContents;
  const state = (extra) => tell({ id, canGoBack: contents.navigationHistory.canGoBack(), ...extra });
  contents.on("did-start-loading", () => state({ loading: true }));
  contents.on("did-stop-loading", () => state({ loading: false }));
  contents.on("dom-ready", () => { contents.setZoomFactor(entry.zoom); });
  contents.on("did-navigate", (_event, url, code) => {
    if (code >= 400) { if (entry.resuming) { entry.resuming = false; void contents.loadURL(entry.startUrl).catch(() => {}); } return; }
    entry.resuming = false;
    if (isWeb(url)) state({ url });
  });
  contents.on("did-navigate-in-page", (_event, url, isMainFrame) => { if (isMainFrame && isWeb(url)) state({ url }); });
  contents.on("did-fail-load", (_event, code, description, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = the load was replaced by another one
    if (entry.resuming) { entry.resuming = false; void contents.loadURL(entry.startUrl).catch(() => {}); return; }
    state({ loading: false, error: description || `error ${code}` });
  });
  contents.on("render-process-gone", () => state({ loading: false, error: "the page stopped working" }));
  views.set(id, entry);
  win.contentView.addChildView(view);
  void contents.loadURL(entry.resuming ? resumeUrl : startUrl).catch(() => {});
  return entry;
}

function closeView(id) {
  const entry = views.get(id);
  if (!entry) return;
  views.delete(id);
  if (win && !win.isDestroyed()) win.contentView.removeChildView(entry.view);
  entry.view.webContents.close();
}

// Only the dashboard page may send these messages - never a website shown in a panel.
function fromDashboard(event) {
  if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return false;
  try { return new URL(event.senderFrame.url).origin === APP_ORIGIN; } catch { return false; }
}
const validId = (id) => typeof id === "string" && id.length > 0 && id.length <= 64;

// Installation controls are restricted to the dashboard's main frame, just like panel controls.
const { createUninstaller } = require("./uninstall.cjs");
const uninstaller = createUninstaller({ app, platform: process.platform, execPath: process.execPath, dialog, openPath: (file) => shell.openPath(file) });
ipcMain.handle("app:uninstall-info", (event) => {
  if (!fromDashboard(event)) throw new Error("Not allowed");
  return uninstaller.info();
});
let uninstallBusy = false;
ipcMain.handle("app:uninstall", async (event) => {
  if (!fromDashboard(event)) throw new Error("Not allowed");
  if (uninstallBusy) return { status: "cancelled", message: "" };
  uninstallBusy = true;
  try { return await uninstaller.run(win); } finally { uninstallBusy = false; }
});

ipcMain.on("panel:sync", (event, id, state) => {
  if (!fromDashboard(event) || !validId(id) || !state || !isWeb(state.url)) return;
  let entry = views.get(id);
  if (!entry) entry = createView(id, state.url, state.resumeUrl);
  else if (entry.startUrl !== state.url) { entry.startUrl = state.url; entry.resuming = false; void entry.view.webContents.loadURL(state.url).catch(() => {}); }
  // The dashboard reports positions in its own pixels; adjust if the dashboard itself is zoomed.
  const factor = win.webContents.getZoomFactor();
  const b = state.bounds ?? {};
  const bounds = { x: Math.round(b.x * factor) || 0, y: Math.round(b.y * factor) || 0, width: Math.max(0, Math.round(b.width * factor) || 0), height: Math.max(0, Math.round(b.height * factor) || 0) };
  entry.visible = Boolean(state.visible);
  place(entry, bounds);
  const zoom = Math.min(3, Math.max(0.25, Number(state.zoom) || 1));
  if (zoom !== entry.zoom) { entry.zoom = zoom; entry.view.webContents.setZoomFactor(zoom); }
});
ipcMain.on("panel:hide", (event, id) => {
  const entry = views.get(id);
  if (!fromDashboard(event) || !entry) return;
  entry.visible = false;
  place(entry);
});
ipcMain.on("panel:command", (event, id, name) => {
  const entry = views.get(id);
  if (!fromDashboard(event) || !entry) return;
  const contents = entry.view.webContents;
  // "status": a panel that has just (re)appeared asks how its site is doing.
  if (name === "status") tell({ id, loading: contents.isLoading(), canGoBack: contents.navigationHistory.canGoBack() });
  else if (name === "reload") contents.reload();
  else if (name === "back" && contents.navigationHistory.canGoBack()) contents.navigationHistory.goBack();
  else if (name === "home") void contents.loadURL(entry.startUrl).catch(() => {});
});
ipcMain.on("panel:keep", (event, ids) => {
  if (!fromDashboard(event) || !Array.isArray(ids)) return;
  for (const id of [...views.keys()]) if (!ids.includes(id)) closeView(id);
});
ipcMain.on("panel:hide-all", (event, hidden) => {
  if (!fromDashboard(event)) return;
  allHidden = Boolean(hidden);
  for (const entry of views.values()) place(entry);
});

// "Open in its own window": a separate window that shares the panels' sign-ins.
function openSiteWindow(url) {
  const popup = new BrowserWindow({ width: 1400, height: 900, autoHideMenuBar: true, backgroundColor: "#FFFFFF", webPreferences: SITE_PREFS });
  void popup.loadURL(url).catch(() => {});
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 1000,
    backgroundColor: "#0B0F19",
    autoHideMenuBar: true,
    kiosk: KIOSK,
    title: app.getName(),
    // The dashboard page gets no Node access; keep these security settings as written.
    // spellcheck is off to save memory; the dashboard has no long text fields.
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  // The dashboard window only ever shows the dashboard; links elsewhere cannot replace it.
  win.webContents.on("will-navigate", (event, url) => {
    try { if (new URL(url).origin !== APP_ORIGIN) event.preventDefault(); } catch { event.preventDefault(); }
  });
  // A dashboard reload starts with nothing open in front of the sites.
  win.webContents.on("did-finish-load", () => { allHidden = false; });
  win.on("closed", () => { views.clear(); win = null; app.quit(); });
  win.loadURL(DEV ? DEV_URL : `http://${HOST}/`);
}

// New windows: sign-in pop-ups opened by a panel site stay inside the app and share its
// sign-ins. A window requested by the dashboard is opened as a site window instead.
app.on("web-contents-created", (_event, contents) => {
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    if (win && contents === win.webContents) {
      if (isWeb(url)) openSiteWindow(url);
      return { action: "deny" };
    }
    if (url === "about:blank" || isWeb(url)) {
      return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#FFFFFF", webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } } };
    }
    return { action: "deny" };
  });
});

if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => {
  if (win?.isMinimized()) win.restore();
  win?.focus();
});
app.on("window-all-closed", () => app.quit());
app.whenReady().then(() => {
  lockDownSites();
  if (DEV) return createWindow();
  if (!build) {
    dialog.showErrorBox(app.getName(), `No complete dashboard build was found. Checked:\n${roots.join("\n")}\n\nDouble-click run-desktop.bat in the extracted project folder. If it fails, share the terminal error above this message.`);
    return app.quit();
  }
  server.once("error", (error) => {
    dialog.showErrorBox(app.getName(), `Could not start: port ${PORT} is in use (${error.code}).`);
    app.quit();
  });
  server.listen(PORT, "127.0.0.1", createWindow);
});
