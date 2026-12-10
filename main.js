const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const Database = require('./database');
const model = require('./protocol-data.json');
const equipmentData = require('./equipment-data.json');
const { resolveForm, makeAct, makeProtocol } = require('./documents');
const extraDocuments = require('./extra-documents');
const importedDocuments = require('./imported-documents');
const importedProtocols = require('./imported-protocols.json');

if (process.platform === 'linux') {
  const profile = app.getPath('userData');
  app.setName('ppr-pls');
  app.setPath('userData', profile);
  app.commandLine.appendSwitch('class', 'ppr-pls');
}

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

async function catalogFor(form) {
  const current = await database.catalog();
  const saved = Array.isArray(form.catalogSnapshot) ? form.catalogSnapshot : [];
  const savedIds = new Set(saved.map(item => item.id));
  return saved.concat(current.filter(item => !savedIds.has(item.id)));
}

async function exportFiles(form) {
  const imported = form.equipment === 'tn' && form.segments?.some(segment => segment.source);
  const extra = form.equipment && form.equipment !== 'tn';
  const catalog = await catalogFor(form);
  const values = imported ? importedDocuments.resolveImportedForm(form, catalog) : extra ? extraDocuments.resolveForm(form, catalog) : resolveForm(form, catalog);
  const selection = await dialog.showOpenDialog(window, {
    title: 'Куда сохранить акт и протокол?', buttonLabel: 'Сохранить комплект',
    properties: ['openDirectory', 'createDirectory']
  });
  if (selection.canceled) return null;
  const label = { tn:'Mini Link TN', micro:'Micro Link GS', mik:'МИК-РЛ' }[form.equipment || 'tn'];
  const act = imported ? importedDocuments.makeImportedAct(values) : extra ? extraDocuments.makeAct(values) : makeAct(values);
  const files = [['Акт проверки ' + label + '.docx', act]];
  if (imported) {
    const outputs = importedDocuments.makeProtocolFiles({ ...form, segments:values.segments,
      workerName:[values.worker.name, values.worker2?.name].filter(Boolean).join(', ') }, importedProtocols, path.join(__dirname, 'templates', 'imported'));
    const sourceLabels = { noyabrsk:'Ноябрьск', ggp:'ГГП', gubkinsky:'Губкинский', vyagp:'ВяГП' };
    for (const output of outputs) {
      const heading = output.sections.some(sheet => values.segments.some(segment => segment.sheet === sheet && /Mini-Link E/.test(segment.equipmentHeading))) ? 'Mini-Link E' : 'Mini-Link TN';
      const pair = outputs.length > 1 ? ' (' + (sourceLabels[output.source] || output.source) + ')' : '';
      files.push([`Протокол проверки ${heading}${pair}.xlsx`, output.bytes]);
    }
  } else values.segments.forEach((s, i) => {
      const pair = (s.left.name + ' — ' + s.right.name).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').slice(0, 75);
      const single = {...values, segments:[s]};
      const protocol = extra ? extraDocuments.makeProtocol(single) : makeProtocol(single);
      files.push([`Протокол ${i+1}. ${pair}.${form.equipment === 'micro' ? 'docx' : 'xlsx'}`, protocol]);
    });
  const folder = await makeFolder(selection.filePaths[0], 'ППР ' + label + ' ' + form.date);
  try {
    for (const [name,bytes] of files) await fs.writeFile(path.join(folder,name), bytes);
  } catch (error) {
    await Promise.allSettled(files.map(([name]) => fs.unlink(path.join(folder,name))));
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
    ipcMain.handle('load', async () => ({ catalog: await database.catalog(), intervals: await database.intervals(), drafts: await database.drafts(), model, equipmentData }));
    ipcMain.handle('interval-remove', (_, id) => database.removeInterval(id));
    ipcMain.handle('interval-add', (_, data) => database.addInterval(data));
    ipcMain.handle('interval-parameters', (_, data) => database.saveIntervalParameters(data));
    ipcMain.handle('record-save', async (_, record) => { await database.saveRecord(record); return database.catalog(); });
    ipcMain.handle('record-remove', async (_, id) => { await database.removeRecord(id); return database.catalog(); });
    ipcMain.handle('draft-save', (_, form) => database.saveDraft(form));
    ipcMain.handle('history-list', () => database.history());
    ipcMain.handle('history-get', (_, id) => database.inspection(id));
    ipcMain.handle('history-save', async (_, form) => {
      const catalog = await catalogFor(form);
      if (form.equipment === 'tn' && form.segments?.some(segment => segment.source)) importedDocuments.resolveImportedForm(form, catalog);
      else if (form.equipment && form.equipment !== 'tn') extraDocuments.resolveForm(form, catalog);
      else resolveForm(form, catalog);
      await database.saveInspection({ ...form, catalogSnapshot: catalog });
      return database.history();
    });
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

