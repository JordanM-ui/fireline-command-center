// Copies the built dashboard next to the desktop shell so it can be packaged into one app folder.
const fs = require("node:fs");
const path = require("node:path");

const from = path.join(__dirname, "..", "dist");
const to = path.join(__dirname, "dist");
if (!fs.existsSync(from)) {
  console.error("No build found. Run `npm run build` first.");
  process.exit(1);
}
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
console.log(`Copied build to ${to}`);
