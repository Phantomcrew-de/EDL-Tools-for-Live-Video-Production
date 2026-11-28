/*!
 * EDL Tool Suite – preload (sandboxed, context-isolated)
 * Exposes a minimal, frozen API. No Node.js objects reach the page.
 */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('edlNative', Object.freeze({
  platform: 'electron',
  /** Deletes localStorage, caches and other site data of the app (DSGVO Art. 17 self-service). */
  clearData: () => ipcRenderer.invoke('edl:clear-data')
}));
