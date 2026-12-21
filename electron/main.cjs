// Desktop shell for the Command Center.
//
//   npm run desktop          build the dashboard and open it as a desktop app (no internet needed for the app itself)
//   npm run desktop:dev      open the desktop window on the running dev server (start `npm run dev` first)
//   npm run desktop:package  produce a double-clickable app in .output/desktop
//   npm run desktop:installer  produce the Windows setup wizard in .output/installer (see installer.json)
//
// Add `-- --kiosk` to open full screen with no window frame (wall monitors).
//
// Sites shown in panels normally refuse to load inside another page (X-Frame-Options /
// CSP frame-ancestors). This shell removes those two restrictions for content loaded in panels,
// which a normal browser cannot do.
const { app, BrowserWindow, dialog, net, session } = require("electron");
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

// Let panels show sites that forbid being embedded. Only responses loaded inside a panel are
// touched, and only the two embedding rules are removed; the rest of each site's security
// policy is left as the site sent it.
// This does not bypass sign-ins, VPNs, certificates, cookie limits, or site-level checks.
// Keep other CSP directives intact; do not disable webSecurity to troubleshoot a panel.
function allowEmbedding() {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (details.resourceType !== "subFrame" || !details.responseHeaders) return callback({});
    const responseHeaders = {};
    for (const [name, values] of Object.entries(details.responseHeaders)) {
      const key = name.toLowerCase();
      if (key === "x-frame-options") continue;
      if (key === "content-security-policy" || key === "content-security-policy-report-only") {
        const kept = values
          .map((value) => value.split(";").filter((directive) => !/^\s*frame-ancestors\b/i.test(directive)).join(";"))
          .filter((value) => value.trim());
        if (kept.length) responseHeaders[name] = kept;
        continue;
      }
      responseHeaders[name] = values;
    }
    callback({ responseHeaders });
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 1000,
    backgroundColor: "#0B0F19",
    autoHideMenuBar: true,
    kiosk: KIOSK,
    title: app.getName(),
    // External pages must not get Node access; keep both security settings as written.
    // spellcheck is off to save memory; the dashboard has no long text fields.
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  win.loadURL(DEV ? DEV_URL : `http://${HOST}/`);
}

// "Launch in popup window" and sign-in popups opened by embedded sites stay inside the app,
// so they share the same signed-in session as the panels.
app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (url === "about:blank" || /^https?:/.test(url)) {
      return { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: "#0B0F19", webPreferences: { contextIsolation: true, nodeIntegration: false } } };
    }
    return { action: "deny" };
  });
});

if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win?.isMinimized()) win.restore();
  win?.focus();
});
app.on("window-all-closed", () => app.quit());
app.whenReady().then(() => {
  allowEmbedding();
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
