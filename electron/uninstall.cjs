// Use only the uninstaller beside the running executable, never a path supplied by a page.
const fs = require("node:fs");
const path = require("node:path");

function createUninstaller({ app, platform, execPath, dialog, openPath }) {
  const executable = path.join(path.dirname(execPath), "Uninstall Command Center.exe");
  function info() {
    const version = app.getVersion();
    if (platform !== "win32" || !app.isPackaged) return { available: false, version, reason: "Uninstall is available only in the Windows app installed with the setup wizard." };
    try {
      if (fs.statSync(executable).isFile()) return { available: true, version, reason: "" };
    } catch { /* Portable copies have no setup-wizard uninstaller. */ }
    return { available: false, version, reason: "This copy has no uninstall wizard. For a portable copy, close the app and delete its app folder." };
  }
  async function run(parent) {
    const current = info();
    if (!current.available) return { status: "unavailable", message: current.reason };
    // A native confirmation cannot be bypassed by sending the IPC request directly.
    const { response } = await dialog.showMessageBox(parent, {
      type: "warning", title: "Uninstall Command Center?",
      message: `Uninstall Command Center ${current.version}?`,
      detail: "This opens the Windows uninstall wizard for the copy you are currently using. Command Center will close when the wizard opens. Your saved settings, custom views and website sign-ins will be kept. It does not delete data on your websites. Save a full backup first if you want a separate copy of your settings.",
      buttons: ["Cancel", "Open uninstall wizard"], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (response !== 1) return { status: "cancelled", message: "" };
    if (!info().available) return { status: "unavailable", message: "The uninstall wizard is no longer available. Use Windows Settings → Apps to remove Command Center." };
    try {
      const error = await openPath(executable);
      if (error) return { status: "error", message: "The uninstall wizard could not open. Use Windows Settings → Apps → Command Center → Uninstall." };
      app.quit();
      return { status: "started", message: "" };
    } catch {
      return { status: "error", message: "The uninstall wizard could not open. Use Windows Settings → Apps → Command Center → Uninstall." };
    }
  }
  return { info, run };
}
module.exports = { createUninstaller };
