// Wraps the packaged app folder (.output/desktop) in a Windows setup wizard.
// What the wizard offers (install folder, shortcuts, uninstaller) is set in installer.json.
// The installer tool is pinned to one version so a new release cannot break packaging.
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const BUILDER = "electron-builder@26.18.0";
const desktop = path.join(__dirname, "..", ".output", "desktop");
const folder = fs.existsSync(desktop) && fs.readdirSync(desktop).find((name) => /-win32-(x64|arm64)$/.test(name));
if (!folder) {
  console.error("No Windows app folder found in .output/desktop. The setup wizard can only be built on a Windows PC.");
  process.exit(1);
}
const arch = folder.endsWith("arm64") ? "arm64" : "x64";
execSync(`npx --yes ${BUILDER} --projectDir "${__dirname}" --config installer.json --prepackaged "${path.join(desktop, folder)}" --win nsis --${arch}`, { stdio: "inherit" });
console.log(`Setup wizard written to ${path.join(__dirname, "..", ".output", "installer")}`);
