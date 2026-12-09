const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ppr', {
  load: () => ipcRenderer.invoke('load'),
  saveRecord: record => ipcRenderer.invoke('record-save', record),
  removeRecord: id => ipcRenderer.invoke('record-remove', id),
  saveDraft: form => ipcRenderer.invoke('draft-save', form),
  exportFiles: form => ipcRenderer.invoke('export', form)
});

