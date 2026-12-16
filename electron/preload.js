// Preload script - runs before page loads
const { contextBridge } = require('electron');

// Expose safe APIs to renderer
contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  isDesktop: true,
  version: process.env.npm_package_version || '1.0.0'
});
