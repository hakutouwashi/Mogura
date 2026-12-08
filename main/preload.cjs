const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getRiddles: () => ipcRenderer.invoke('riddles:get'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: settings => ipcRenderer.invoke('settings:save', settings),
  getScores: () => ipcRenderer.invoke('scores:get'),
  addScore: entry => ipcRenderer.invoke('scores:add', entry),
  updateScoreName: (id, name) => ipcRenderer.invoke('scores:update-name', id, name),
  quitApp: () => ipcRenderer.send('app:quit')
});
