/* Nexora AI — desktop entry (Electron) */
const { app, BrowserWindow, shell, ipcMain } = require('electron');
const net = require('node:net');
const { fork } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

const SERVER = path.join(__dirname, 'srv', 'server.bundle.mjs');
const DIST = path.join(__dirname, 'dist');
const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  let child = null;
  let win = null;
  let quitGuard = false;

  function freePort() {
    return new Promise((resolve, reject) => {
      const s = net.createServer();
      s.listen(0, '127.0.0.1', () => {
        const p = s.address().port;
        s.close(() => resolve(p));
      });
      s.on('error', reject);
    });
  }

  function waitHealth(port, tries = 80) {
    return new Promise((resolve, reject) => {
      const tick = (n) => {
        const req = http.get({ host: '127.0.0.1', port, path: '/api/health' }, (res) => {
          res.resume();
          if (res.statusCode === 200) resolve();
          else if (n <= 0) reject(new Error('health timeout'));
          else setTimeout(() => tick(n - 1), 250);
        });
        req.on('error', () => (n <= 0 ? reject(new Error('health error')) : setTimeout(() => tick(n - 1), 250)));
      };
      tick(tries);
    });
  }

  async function startServer() {
    const port = await freePort();
    const dataDir = path.join(app.getPath('userData'), 'data');
    const workspace = path.join(app.getPath('userData'), 'workspace');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(workspace, { recursive: true });

    child = fork(SERVER, ['--prod'], {
      env: {
        ...process.env,
        PORT: String(port),
        NEXORA_ROOT: __dirname,
        NEXORA_DATA_DIR: dataDir,
        NEXORA_WORKSPACE: workspace,
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child.stdout.on('data', (d) => console.log('[nexora]', String(d).trim()));
    child.stderr.on('data', (d) => console.error('[nexora]', String(d).trim()));
    child.on('exit', (code) => {
      if (code && code !== 0 && win) app.quit();
    });

    await waitHealth(port);
    return port;
  }

  async function createWindow(port) {
    win = new BrowserWindow({
      width: 1600,
      height: 900,
      minWidth: 1180,
      minHeight: 720,
      show: false,
      backgroundColor: '#0a0a0c',
      title: 'Nexora AI',
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: path.join(__dirname, 'preload.cjs'),
      },
    });

    win.once('ready-to-show', () => win.show());

    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('http://127.0.0.1') || url.startsWith(`http://localhost:${port}`)) {
        return { action: 'allow' };
      }
      shell.openExternal(url);
      return { action: 'deny' };
    });

    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith(`http://127.0.0.1:${port}`)) e.preventDefault();
    });

    await win.loadURL(`http://127.0.0.1:${port}/`);
  }

  ipcMain.on('nx:open-external', (_e, url) => {
    const u = String(url || '');
    if (/^https?:\/\//i.test(u)) shell.openExternal(u);
  });

  app.whenReady().then(async () => {
    try {
      if (!fs.existsSync(DIST)) throw new Error('dist/ не найден в установке');
      const port = await startServer();
      await createWindow(port);
    } catch (err) {
      console.error('[nexora] init failed:', err);
      app.quit();
    }
  });

  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', (event) => {
    if (quitGuard) return;
    quitGuard = true;
    event.preventDefault();
    // Give the renderer a short grace period to flush localStorage.
    setTimeout(() => {
      if (child && !child.killed) child.kill();
      app.quit();
    }, 400);
  });
}
