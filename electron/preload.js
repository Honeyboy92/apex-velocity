const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  isDesktop: true,
  version: '1.0.0',
  checkForUpdates: () => ipcRenderer.send('check-update')
});
