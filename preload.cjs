const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kingdomWindow', {
  takeScreenshot: () => ipcRenderer.invoke('take-game-shot'),
  fullscreen: value => ipcRenderer.invoke('game-fullscreen', value),
  onFullscreen: listener => ipcRenderer.on('game-window-mode', (_, value) => listener(value)),
  onScreenshot: listener => ipcRenderer.on('shot-result', (_, result) => listener(result)),
});
