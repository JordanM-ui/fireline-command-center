import { afterEach, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { scripts } = require("../../package.json");
const { findBuild, buildRoots } = require("../../electron/build-paths.cjs");
const temps: string[] = [];
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "command-desktop-"));
  temps.push(root);
  return root;
}
function complete(root: string, assets: string) {
  mkdirSync(path.join(root, "server"), { recursive: true });
  mkdirSync(path.join(root, assets, "assets"), { recursive: true });
  writeFileSync(path.join(root, "server", "index.mjs"), "export default { fetch() {} };");
}
afterEach(() => temps.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

describe("desktop build discovery", () => {
  it("specifies an Electron release so packaging does not depend on a local Electron install", () => {
    expect(scripts["desktop:package"]).toContain("--electron-version=45.8.2");
  });
  it("setup wizard lets the user pick the folder, adds shortcuts and keeps settings on uninstall", () => {
    const { nsis } = require("../../electron/installer.json");
    expect(nsis.oneClick).toBe(false);
    expect(nsis.allowToChangeInstallationDirectory).toBe(true);
    expect(nsis.createDesktopShortcut).toBe("always");
    expect(nsis.createStartMenuShortcut).toBe(true);
    expect(nsis.deleteAppDataOnUninstall).toBe(false);
    expect(scripts["desktop:installer"]).toContain("make-installer.cjs");
  });
  it("setup wizard asks before replacing an older installed copy", () => {
    const { nsis } = require("../../electron/installer.json");
    const script = readFileSync(path.join(import.meta.dirname, "../../electron", nsis.include), "utf8");
    expect(script).toContain("!macro customInit");
    expect(script).toContain("MB_YESNO");
    expect(script).toContain("Quit");
  });
  it("opens dist/client builds", () => {
    const root = path.join(fixture(), "dist");
    complete(root, "client");
    expect(findBuild([root])).toEqual({ root, server: path.join(root, "server", "index.mjs"), client: path.join(root, "client") });
  });
  it("opens exported .output/public builds rather than rejecting a successful build", () => {
    const repo = fixture();
    const root = path.join(repo, ".output");
    complete(root, "public");
    expect(findBuild(buildRoots(path.join(repo, "electron")))?.client).toBe(path.join(root, "public"));
  });
  it("skips incomplete folders and uses a fresh build rather than an old packaged copy", () => {
    const repo = fixture();
    mkdirSync(path.join(repo, "dist"));
    complete(path.join(repo, ".output"), "public");
    complete(path.join(repo, "electron", "dist"), "client");
    expect(findBuild(buildRoots(path.join(repo, "electron")))?.root).toBe(path.join(repo, ".output"));
  });
  it("packaged apps load their own bundled files", () => {
    const repo = fixture();
    complete(path.join(repo, "dist"), "client");
    complete(path.join(repo, "electron", "dist"), "public");
    expect(findBuild(buildRoots(path.join(repo, "electron"), true))?.root).toBe(path.join(repo, "electron", "dist"));
  });
  it("reports no build when the server or client assets are missing", () => {
    const root = fixture();
    mkdirSync(path.join(root, "server"));
    writeFileSync(path.join(root, "server", "index.mjs"), "");
    expect(findBuild([root])).toBeNull();
  });
});
