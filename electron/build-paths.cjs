const fs = require("node:fs");
const path = require("node:path");

// Nitro uses client/ or public/ depending on its build target. Require both the
// server entry and assets, not just an empty folder left over from an old build.
function findBuild(roots) {
  for (const root of roots) {
    const server = ["index.mjs", "index.js"].map((name) => path.join(root, "server", name)).find((file) => fs.existsSync(file));
    if (server) {
      const client = ["client", "public"].map((name) => path.join(root, name)).find((dir) => fs.existsSync(path.join(dir, "assets")));
      if (client) return { root, server, client };
    }
    if (fs.existsSync(path.join(root, "index.html"))) return { root, server: null, client: root };
  }
  return null;
}

function buildRoots(shellDir, packaged = false) {
  const staged = ["dist", ".output"].map((name) => path.join(shellDir, name));
  // Fresh source builds win over a stale copy left by previous packaging.
  return packaged ? staged : ["dist", ".output"].map((name) => path.join(shellDir, "..", name)).concat(staged);
}

module.exports = { findBuild, buildRoots };
