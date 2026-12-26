/* Preload for the Nexora AI desktop app — expose a small, safe bridge. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nexora', {
  /** Open a URL in the system browser (Live Server, external links). */
  openExternal: (url) => {
    try {
      ipcRenderer.send('nx:open-external', String(url));
    } catch {
      /* ignore */
    }
  },
});
