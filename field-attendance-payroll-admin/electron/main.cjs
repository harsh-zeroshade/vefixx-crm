const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const url = require('url');

const isDev = process.env.NODE_ENV === 'development';

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'VeFixx Admin',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#060D1A',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
    // Frameless feel — keep default frame for now for stability
    show: false,
  });

  // Show only once fully loaded (avoids white flash)
  win.once('ready-to-show', () => win.show());

  if (isDev) {
    // Dev: load from Vite dev server
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools();
  } else {
    // Production: load the built index.html
    win.loadURL(
      url.format({
        pathname: path.join(__dirname, '..', 'dist', 'index.html'),
        protocol: 'file:',
        slashes: true,
      })
    );
  }

  // Open external links in the system browser, not inside Electron
  win.webContents.setWindowOpenHandler(({ url: href }) => {
    if (href.startsWith('http')) {
      shell.openExternal(href);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
