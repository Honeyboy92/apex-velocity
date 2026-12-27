// Preload script - runs before page loads
const { contextBridge, ipcRenderer } = require('electron');

// Expose safe APIs to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  checkUpdates:()=>ipcRenderer.invoke('game:check'),
  platform: process.platform,
  isDesktop: true,
  version: process.env.npm_package_version || '1.0.0'
});
