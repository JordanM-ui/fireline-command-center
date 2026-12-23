// The only doorway between the dashboard page and the desktop app.
// The dashboard can ask for a site view to be placed, hidden, reloaded or closed, or open its own installation’s uninstall wizard.
// Websites shown in panels never get this; they run as ordinary, separate web pages.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("commandCenterDesktop", {
  uninstallInfo: () => ipcRenderer.invoke("app:uninstall-info"),
  uninstall: () => ipcRenderer.invoke("app:uninstall"),
  sync: (id, state) => ipcRenderer.send("panel:sync", id, state),
  hide: (id) => ipcRenderer.send("panel:hide", id),
  command: (id, name) => ipcRenderer.send("panel:command", id, name),
  keep: (ids) => ipcRenderer.send("panel:keep", ids),
  hideAll: (hidden) => ipcRenderer.send("panel:hide-all", hidden),
  onEvent: (listener) => {
    const handler = (_event, data) => listener(data);
    ipcRenderer.on("panel:event", handler);
    return () => ipcRenderer.removeListener("panel:event", handler);
  },
});
