import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { startGameServer } from './serve.mjs';

const settings = process.argv.slice(1);
const onlineUrl = settings.find(value => value.startsWith('--online-url='))?.slice('--online-url='.length);
let gameWindow;
let server;

function setupDesktopControls(win, origin) {
  const contents = win.webContents;
  const gameRoot = app.isPackaged ? dirname(app.getPath('exe')) : app.getAppPath();
  const shots = join(gameRoot, 'screenshots');
  const fallback = join(app.getPath('documents'), app.getName(), 'screenshots');
  let captureQueue = Promise.resolve();
  const authorized = event => event.sender === contents && event.senderFrame === contents.mainFrame &&
    new URL(event.senderFrame.url).origin === origin;

  async function capture() {
    if (win.isDestroyed()) return;
    try {
      const frame = await contents.capturePage();
      if (frame.isEmpty()) throw new Error('empty capture');
      const filename = 'cronakin-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8) + '.png';
      let directory = shots;
      const bytes = frame.toPNG();
      async function store() {
        await mkdir(directory, { recursive: true });
        await writeFile(join(directory, filename), bytes, { flag: 'wx' });
      }
      try { await store(); }
      catch (error) {
        if (!['EROFS', 'EACCES', 'EPERM'].includes(error.code)) throw error;
        directory = fallback;
        await store();
      }
      contents.send('shot-result', { filename, directory, preview: frame.resize({ width: 240 }).toDataURL() });
    } catch {
      if (!win.isDestroyed()) contents.send('shot-result', { error: 'Не удалось сохранить снимок. Проверь свободное место и доступ к папке игры.' });
    }
  }
  function queueShot() {
    captureQueue = captureQueue.then(capture, capture);
    return captureQueue;
  }
  contents.on('before-input-event', (event, input) => {
    if (input.key !== 'F12') return;
    event.preventDefault();
    if (input.type === 'keyDown' && !input.isAutoRepeat) void queueShot();
  });
  ipcMain.handle('take-game-shot', event => authorized(event) && queueShot());
  ipcMain.handle('game-fullscreen', (event, value) => {
    if (!authorized(event)) return false;
    if (typeof value === 'boolean') win.setFullScreen(value);
    return win.isFullScreen();
  });
  for (const name of ['enter-full-screen', 'leave-full-screen']) {
    win.on(name, () => contents.send('game-window-mode', win.isFullScreen()));
  }
}

async function launch() {
  let address;
  if (onlineUrl) {
    address = new URL(onlineUrl);
    if (address.protocol !== 'https:' || address.username || address.password || address.pathname !== '/') {
      throw new Error('Укажи HTTPS-адрес опубликованной игры или ссылки на комнату.');
    }
  } else {
    const lan = settings.includes('--lan');
    const port = Number(settings.find(value => /^--game-port=\d+$/.test(value))?.split('=')[1] ?? 8097);
    server = await startGameServer({ port, host: lan ? '0.0.0.0' : '127.0.0.1', lan,
      dataDir: join(app.getPath('userData'), 'matches') });
    address = new URL('http://127.0.0.1:' + port + '/');
  }

  Menu.setApplicationMenu(null);
  gameWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 375,
    minHeight: 560,
    backgroundColor: '#313c4d',
    icon: fileURLToPath(new URL('./assets/kingdom.ico', import.meta.url)),
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)) },
  });
  const contents = gameWindow.webContents;
  setupDesktopControls(gameWindow, address.origin);
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  contents.session.setPermissionCheckHandler(() => false);
  const confineNavigation = event => {
    if (new URL(event.url).origin !== address.origin) event.preventDefault();
  };
  contents.on('will-navigate', confineNavigation);
  contents.on('will-redirect', confineNavigation);
  gameWindow.once('ready-to-show', () => gameWindow.show());
  await gameWindow.loadURL(address.href);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!gameWindow || gameWindow.isDestroyed()) return;
    if (gameWindow.isMinimized()) gameWindow.restore();
    gameWindow.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => server?.close());
  app.whenReady().then(launch).catch(error => {
    dialog.showErrorBox(app.getName(), error.code === 'EADDRINUSE'
      ? 'Порт игры уже используется. Закрой предыдущую версию или запусти игру с другим портом.'
      : 'Не удалось открыть игру. ' + error.message);
    app.quit();
  });
}
