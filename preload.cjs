const { contextBridge, ipcRenderer } = require('electron');

const diagnostics = {};
if (process.argv.includes('--cronakin-journal')) {
  diagnostics.record = (kind, round, outcome, mode, error) =>
    ipcRenderer.send('dev-event', { kind, round, outcome, mode, error });
  window.addEventListener('error', () => diagnostics.record('error', 0, 'error', 'desktop', 'renderer'));
  window.addEventListener('unhandledrejection', () => diagnostics.record('error', 0, 'error', 'desktop', 'unhandled'));
}

contextBridge.exposeInMainWorld('kingdomWindow', {
  ...diagnostics,
  takeScreenshot: () => ipcRenderer.invoke('take-game-shot'),
  fullscreen: value => ipcRenderer.invoke('game-fullscreen', value),
  onFullscreen: listener => ipcRenderer.on('game-window-mode', (_, value) => listener(value)),
  onScreenshot: listener => ipcRenderer.on('shot-result', (_, result) => listener(result)),
});
