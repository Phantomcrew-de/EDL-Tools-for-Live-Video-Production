/*!
 * EDL Tool Suite – preload (sandboxed, context-isolated)
 * Exposes a minimal, frozen API. No Node.js objects reach the page.
 */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('edlNative', Object.freeze({
  platform: 'electron',
  /** Deletes localStorage, caches and other site data of the app (DSGVO Art. 17 self-service). */
  clearData: () => ipcRenderer.invoke('edl:clear-data'),
  /** Update availability is delivered only after a successful GitHub check finds a newer release. */
  getUpdateInfo: () => ipcRenderer.invoke('edl:update-info'),
  onUpdateAvailable: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, info) => callback(info);
    ipcRenderer.on('edl:update-available', listener);
    return () => ipcRenderer.removeListener('edl:update-available', listener);
  },
  updateAction: (action) => ipcRenderer.invoke('edl:update-action', action)
}));
