const { app, BrowserWindow, Menu, shell, ipcMain, session, dialog } = require('electron');
const path = require('path');
const https = require('https');

let mainWindow;
const CURRENT_VERSION = '1.0.0';
const UPDATE_URL = 'https://raw.githubusercontent.com/Honeyboy92/apex-velocity/main/version.json';

// ── CHECK FOR UPDATES ──────────────────────────────
function checkForUpdates(silent = false) {
  https.get(UPDATE_URL, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      try {
        const info = JSON.parse(data);
        if (info.version && info.version !== CURRENT_VERSION) {
          // New version available!
          dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: '🚀 Update Available!',
            message: `Apex Velocity v${info.version} is available!\n\nWhat's new:\n${info.notes || 'Bug fixes and improvements'}`,
            buttons: ['Download Update', 'Later'],
            defaultId: 0,
            cancelId: 1
          }).then(result => {
            if (result.response === 0) {
              // Open download link in browser
              shell.openExternal(info.download || 'https://github.com/Honeyboy92/apex-velocity/releases/latest');
            }
          });
        } else if (!silent) {
          dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: '✅ Up to Date',
            message: `You are running the latest version (v${CURRENT_VERSION})`,
            buttons: ['OK']
          });
        }
      } catch (e) {
        if (!silent) {
          dialog.showMessageBox(mainWindow, {
            type: 'error',
            title: 'Update Check Failed',
            message: 'Could not check for updates. Check your internet connection.',
            buttons: ['OK']
          });
        }
      }
    });
  }).on('error', () => {
    if (!silent) {
      dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'No Connection',
        message: 'Could not connect to update server.',
        buttons: ['OK']
      });
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 800,
    minHeight: 600,
    title: 'Apex Velocity',
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webgl: true,
    },
    backgroundColor: '#05060c',
    show: false,
    titleBarStyle: 'default',
    autoHideMenuBar: true,
  });

  mainWindow.loadFile('index.html');

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.maximize();
    // Check for updates silently on startup (after 3 seconds)
    setTimeout(() => checkForUpdates(true), 3000);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => { mainWindow = null; });

  // ── MENU ──
  const menu = Menu.buildFromTemplate([
    {
      label: 'Game',
      submenu: [
        {
          label: '🔄 Check for Updates',
          click: () => checkForUpdates(false)
        },
        { type: 'separator' },
        {
          label: '⛶ Full Screen',
          accelerator: 'F11',
          click: () => mainWindow.setFullScreen(!mainWindow.isFullScreen())
        },
        {
          label: '↺ Reload',
          accelerator: 'F5',
          click: () => mainWindow.reload()
        },
        { type: 'separator' },
        {
          label: '✕ Quit',
          accelerator: 'Alt+F4',
          click: () => app.quit()
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Zoom In',  accelerator: 'CmdOrCtrl+=', click: () => { const z = mainWindow.webContents.getZoomFactor(); mainWindow.webContents.setZoomFactor(Math.min(z + 0.1, 2)); } },
        { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => { const z = mainWindow.webContents.getZoomFactor(); mainWindow.webContents.setZoomFactor(Math.max(z - 0.1, 0.5)); } },
        { label: 'Reset',    accelerator: 'CmdOrCtrl+0', click: () => mainWindow.webContents.setZoomFactor(1) }
      ]
    }
  ]);
  Menu.setApplicationMenu(menu);
}

// ── IPC: in-game update button ──────────────────────
ipcMain.on('check-update', () => checkForUpdates(false));

app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['*://*.googlesyndication.com/*', '*://*.doubleclick.net/*'] },
    (d, done) => done({ cancel: true })
  );
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
