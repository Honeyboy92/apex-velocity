const { app, BrowserWindow, Menu, shell, ipcMain, session } = require('electron');
const path = require('path');

// Keep window reference
let mainWindow;
const updates=require('./updates')(path.join(app.getPath('userData'),'web-releases'));
ipcMain.handle('game:check',event=>{
  if(event.sender!==mainWindow?.webContents||event.senderFrame!==event.sender.mainFrame)return null;
  return updates.check().catch(()=>null);
});

function createWindow() {
  // Create the browser window
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 800,
    minHeight: 600,
    title: 'Apex Velocity',
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      sandbox:true,
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      // Allow WebGL
      webgl: true,
    },
    // Nice dark window
    backgroundColor: '#05060c',
    show: false, // Don't show until ready
    titleBarStyle: 'default',
    autoHideMenuBar: true, // Hide menu bar (cleaner look)
  });

  // Load the game
  updates.restore().then(file=>mainWindow?.loadFile(file)).catch(()=>mainWindow?.loadFile('index.html'));

  // Show window when ready (no white flash)
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    // Start maximized for best experience
    mainWindow.maximize();
  });

  // Open external links in browser, not in app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if(/^https?:\/\//i.test(url))shell.openExternal(url);
    return { action: 'deny' };
  });

  // Window closed
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Create simple menu
  const menu = Menu.buildFromTemplate([
    {
      label: 'Game',
      submenu: [
        {
          label: 'Full Screen',
          accelerator: 'F11',
          click: () => {
            mainWindow.setFullScreen(!mainWindow.isFullScreen());
          }
        },
        {
          label: 'Reload',
          accelerator: 'F5',
          click: () => mainWindow.reload()
        },
        { type: 'separator' },
        {
          label: 'Quit',
          accelerator: 'Alt+F4',
          click: () => app.quit()
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Zoom In',
          accelerator: 'CmdOrCtrl+=',
          click: () => {
            const zoom = mainWindow.webContents.getZoomFactor();
            mainWindow.webContents.setZoomFactor(Math.min(zoom + 0.1, 2));
          }
        },
        {
          label: 'Zoom Out',
          accelerator: 'CmdOrCtrl+-',
          click: () => {
            const zoom = mainWindow.webContents.getZoomFactor();
            mainWindow.webContents.setZoomFactor(Math.max(zoom - 0.1, 0.5));
          }
        },
        {
          label: 'Reset Zoom',
          accelerator: 'CmdOrCtrl+0',
          click: () => mainWindow.webContents.setZoomFactor(1)
        }
      ]
    }
  ]);
  Menu.setApplicationMenu(menu);
}

// App ready
app.whenReady().then(() => {
  // AdSense is for websites only, so the desktop app never loads it
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['*://*.googlesyndication.com/*', '*://*.doubleclick.net/*'] }, (d, done) => done({ cancel: true }));
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Quit when all windows closed (Windows/Linux)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Performance: disable hardware acceleration issues
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('enable-accelerated-2d-canvas');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
