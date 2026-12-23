import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const { createUninstaller } = require("../../electron/uninstall.cjs");
const roots: string[] = [];
afterEach(() => { roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })); });
// Fake the OS launch: these tests must never remove real software.
function fixture({ platform = "win32", packaged = true, exists = true, response = 1, error = "" } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "command-uninstall-")); roots.push(root);
  const executable = path.join(root, "Uninstall Command Center.exe");
  if (exists) writeFileSync(executable, "test fixture");
  const app = { isPackaged: packaged, getVersion: () => "1.1.0", quit: vi.fn() };
  const dialog = { showMessageBox: vi.fn().mockResolvedValue({ response }) };
  const openPath = vi.fn().mockResolvedValue(error);
  return { control: createUninstaller({ app, platform, execPath: path.join(root, "Command Center.exe"), dialog, openPath }), app, dialog, openPath, executable };
}

describe("current installation uninstall", () => {
  it("opens only the uninstaller next to the running copy after confirmation, then closes the app", async () => {
    const f = fixture();
    expect(f.control.info()).toMatchObject({ available: true, version: "1.1.0" });
    expect(await f.control.run({})).toMatchObject({ status: "started" });
    expect(f.dialog.showMessageBox).toHaveBeenCalledWith({}, expect.objectContaining({ message: "Uninstall Command Center 1.1.0?", defaultId: 0, cancelId: 0 }));
    expect(f.openPath).toHaveBeenCalledExactlyOnceWith(f.executable);
    expect(f.app.quit).toHaveBeenCalledOnce();
  });
  it("does nothing when the user cancels", async () => {
    const f = fixture({ response: 0 });
    expect(await f.control.run({})).toMatchObject({ status: "cancelled" });
    expect(f.openPath).not.toHaveBeenCalled(); expect(f.app.quit).not.toHaveBeenCalled();
  });
  it.each([{ platform: "linux" }, { packaged: false }, { exists: false }])("never launches from unsupported or portable copies: %j", async (options) => {
    const f = fixture(options);
    expect(f.control.info().available).toBe(false);
    expect(await f.control.run({})).toMatchObject({ status: "unavailable" });
    expect(f.dialog.showMessageBox).not.toHaveBeenCalled(); expect(f.openPath).not.toHaveBeenCalled(); expect(f.app.quit).not.toHaveBeenCalled();
  });
  it("keeps the app open if the wizard fails to launch", async () => {
    const f = fixture({ error: "Launch failed" });
    expect(await f.control.run({})).toMatchObject({ status: "error" });
    expect(f.app.quit).not.toHaveBeenCalled();
  });
  it("rechecks the uninstaller after confirmation", async () => {
    const f = fixture();
    f.dialog.showMessageBox.mockImplementation(async () => { rmSync(f.executable); return { response: 1 }; });
    expect(await f.control.run({})).toMatchObject({ status: "unavailable" });
    expect(f.openPath).not.toHaveBeenCalled(); expect(f.app.quit).not.toHaveBeenCalled();
  });
});
