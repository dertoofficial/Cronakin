import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { startGameServer } from './serve.mjs';

const settings = process.argv.slice(1);
const onlineUrl = settings.find(value => value.startsWith('--online-url='))?.slice('--online-url='.length);
const developer = !onlineUrl && (app.isPackaged
  ? existsSync(fileURLToPath(new URL('./developer/diagnostics.mjs', import.meta.url)))
  : settings.includes('--developer'));
const gameRoot = app.isPackaged ? dirname(app.getPath('exe')) : app.getAppPath();
if (developer) app.setPath('userData', join(app.getPath('userData'), 'Development'));
let gameWindow;
let server;
let journal;

function recordDesktop(kind, error) {
  journal?.record({ kind, error, round: 0, outcome: error ? 'error' : 'ok', mode: 'desktop' });
}

function updateTitle() {
  if (!gameWindow || gameWindow.isDestroyed() || !journal) return;
  gameWindow.setTitle('Cronakin Dev · ' + (journal.disabled ? 'Журнал недоступен' : 'F8 — Открыть журналы'));
}

function setupDesktopControls(win, origin) {
  const contents = win.webContents;
  const shots = join(gameRoot, 'screenshots');
  const fallback = join(app.getPath('documents'), app.getName(), 'screenshots');
  let captureQueue = Promise.resolve();
  const authorized = event => event.sender === contents && event.senderFrame === contents.mainFrame &&
    new URL(event.senderFrame.url).origin === origin;

  if (journal) {
    ipcMain.on('dev-event', (event, data) => {
      if (authorized(event)) journal.record(data);
    });
    contents.on('render-process-gone', () => recordDesktop('error', 'crash'));
    win.on('unresponsive', () => recordDesktop('error', 'unresponsive'));
    win.on('page-title-updated', event => event.preventDefault());
    updateTitle();
    contents.on('before-input-event', (event, input) => {
      if (input.key !== 'F8') return;
      event.preventDefault();
      if (input.type === 'keyDown' && !input.isAutoRepeat && !journal.disabled) {
        void journal.flush().then(() => shell.openPath(journal.directory));
      }
    });
  }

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
      recordDesktop('error', 'screenshot');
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
  if (developer) {
    const { createJournal } = await import('./developer/diagnostics.mjs');
    journal = createJournal({ root: gameRoot, build: app.getVersion(), onError: updateTitle });
    recordDesktop('launch');
  }
  let address;
  if (onlineUrl) {
    address = new URL(onlineUrl);
    if (address.protocol !== 'https:' || address.username || address.password || address.pathname !== '/') {
      throw new Error('Укажи HTTPS-адрес опубликованной игры или ссылки на комнату.');
    }
  } else {
    const lan = settings.includes('--lan');
    const port = Number(settings.find(value => /^--game-port=\d+$/.test(value))?.split('=')[1] ?? (developer ? 8098 : 8097));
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
      additionalArguments: developer ? ['--cronakin-journal'] : [],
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
  app.on('before-quit', event => {
    if (journal?.busy) {
      event.preventDefault();
      void journal.flush().then(() => app.quit());
    } else server?.close();
  });
  app.whenReady().then(launch).catch(error => {
    dialog.showErrorBox(app.getName(), error.code === 'EADDRINUSE'
      ? 'Порт игры уже используется. Закрой предыдущую версию или запусти игру с другим портом.'
      : 'Не удалось открыть игру. ' + error.message);
    app.quit();
  });
}
