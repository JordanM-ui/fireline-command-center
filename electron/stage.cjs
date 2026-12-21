// Copies the built dashboard next to the desktop shell so it can be packaged into one app folder.
const fs = require("node:fs");
const path = require("node:path");

const { findBuild } = require("./build-paths.cjs");
const build = findBuild([path.join(__dirname, "..", "dist"), path.join(__dirname, "..", ".output")]);
const from = build?.root;
const to = path.join(__dirname, "dist");
if (!from) {
  console.error("No complete build found in dist or .output. Run npm run build and check its errors first.");
  process.exit(1);
}
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
console.log(`Copied build to ${to}`);
