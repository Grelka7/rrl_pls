const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const Database = require('./database');
const model = require('./protocol-data.json');
const { resolveForm, makeAct, makeProtocol } = require('./documents');

let database;
let window;

function openWindow() {
  window = new BrowserWindow({
    width: 1240, height: 850, minWidth: 840, minHeight: 610,
    backgroundColor: '#f5f6f1', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  window.setMenu(null);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.loadFile(path.join(__dirname, 'index.html'));
}

async function makeFolder(parent, name) {
  for (let n = 1; ; n++) {
    const dir = path.join(parent, n === 1 ? name : name + ' (' + n + ')');
    try {
      await fs.mkdir(dir);
      return dir;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

async function exportFiles(form) {
  const values = resolveForm(form, await database.catalog());
  const selection = await dialog.showOpenDialog(window, {
    title: 'Куда сохранить акт и протокол?', buttonLabel: 'Сохранить комплект',
    properties: ['openDirectory', 'createDirectory']
  });
  if (selection.canceled) return null;
  const act = makeAct(values);
  const protocol = makeProtocol(values);
  const folder = await makeFolder(selection.filePaths[0], 'ППР Mini-Link ' + form.date);
  const actFile = path.join(folder, 'Акт проверки Mini-Link TN.docx');
  const protocolFile = path.join(folder, 'Протокол проверки Mini-Link TN.xlsx');
  try {
    await fs.writeFile(actFile, act);
    await fs.writeFile(protocolFile, protocol);
  } catch (error) {
    await Promise.allSettled([fs.unlink(actFile), fs.unlink(protocolFile)]);
    await fs.rmdir(folder).catch(() => {});
    throw error;
  }
  return folder;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(async () => {
    database = new Database(path.join(app.getPath('userData'), 'ppr.sqlite3'));
    await database.init();
    ipcMain.handle('load', async () => ({ catalog: await database.catalog(), draft: await database.draft(), model }));
    ipcMain.handle('record-save', async (_, record) => { await database.saveRecord(record); return database.catalog(); });
    ipcMain.handle('record-remove', async (_, id) => { await database.removeRecord(id); return database.catalog(); });
    ipcMain.handle('draft-save', (_, form) => database.saveDraft(form));
    ipcMain.handle('export', (_, form) => exportFiles(form));
    openWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openWindow(); });
  }).catch(error => {
    dialog.showErrorBox('Не удалось открыть приложение ППР', error.message);
    app.quit();
  });
  app.on('before-quit', () => database?.db.close());
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}

