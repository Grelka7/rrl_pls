const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ppr', {
  removeInterval: id => ipcRenderer.invoke('interval-remove', id),
  addInterval: data => ipcRenderer.invoke('interval-add', data),
  saveInterval: data => ipcRenderer.invoke('interval-parameters', data),
  load: () => ipcRenderer.invoke('load'),
  saveRecord: record => ipcRenderer.invoke('record-save', record),
  removeRecord: id => ipcRenderer.invoke('record-remove', id),
  saveDraft: form => ipcRenderer.invoke('draft-save', form),
  history: () => ipcRenderer.invoke('history-list'),
  historyGet: id => ipcRenderer.invoke('history-get', id),
  historySave: form => ipcRenderer.invoke('history-save', form),
  exportFiles: form => ipcRenderer.invoke('export', form)
});

