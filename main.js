const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const Database = require('./database');

let mainWindow;
let db;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 479,
        height: 744,
        autoHideMenuBar: true,
         icon: path.join(__dirname, 'icon.png'),
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            enableRemoteModule: true
        }
    });

    // Полностью удаляем меню
    mainWindow.setMenu(null);
    
    // Загружаем index.html
    mainWindow.loadFile('index.html');
    
    // Открываем DevTools для отладки
    // mainWindow.webContents.openDevTools();
}

// Инициализация базы данных
function initDatabase() {
    db = new Database();
    
    // Обработчики для номеров пропусков - ДОБАВЛЯЕМ ЭТИ ТРИ НОВЫХ ОБРАБОТЧИКА
    ipcMain.handle('database:getNextPassNumber', async () => {
        return await db.getNextPassNumber();
    });
    
    ipcMain.handle('database:updatePassNumber', async (event, newNumber) => {
        return await db.updatePassNumber(newNumber);
    });
    
    ipcMain.handle('database:getMaxPassNumber', async () => {
        return await db.getMaxPassNumber();
    });
    
    // УДАЛЯЕМ или КОММЕНТИРУЕМ старый обработчик, если он больше не нужен
    // ipcMain.handle('database:getLastPassNumber', async () => {
    //     return await db.getLastPassNumber();
    // });
    
    // Обработчики для предъявителей
    ipcMain.handle('database:getPresenters', async () => {
        return await db.getPresenters();
    });
    
    ipcMain.handle('database:getOrganizations', async () => {
        return await db.getOrganizations();
    });
    
    ipcMain.handle('database:getVehicles', async () => {
        return await db.getVehicles();
    });
    
    ipcMain.handle('database:getResponsibles', async () => {
        return await db.getResponsibles();
    });
    
    ipcMain.handle('database:addPresenter', async (event, name) => {
        return await db.addPresenter(name);
    });
    
    ipcMain.handle('database:addOrganization', async (event, name) => {
        return await db.addOrganization(name);
    });
    
    ipcMain.handle('database:addVehicle', async (event, data) => {
        return await db.addVehicle(data);
    });
    
    ipcMain.handle('database:addResponsible', async (event, data) => {
        return await db.addResponsible(data);
    });
    
    ipcMain.handle('database:updatePresenter', async (event, id, name) => {
        return await db.updatePresenter(id, name);
    });
    
    ipcMain.handle('database:updateOrganization', async (event, id, name) => {
        return await db.updateOrganization(id, name);
    });
    
    ipcMain.handle('database:updateVehicle', async (event, id, data) => {
        return await db.updateVehicle(id, data);
    });
    
    ipcMain.handle('database:updateResponsible', async (event, id, data) => {
        return await db.updateResponsible(id, data);
    });
    
    ipcMain.handle('database:deletePresenter', async (event, id) => {
        return await db.deletePresenter(id);
    });
    
    ipcMain.handle('database:deleteOrganization', async (event, id) => {
        return await db.deleteOrganization(id);
    });
    
    ipcMain.handle('database:deleteVehicle', async (event, id) => {
        return await db.deleteVehicle(id);
    });
    
    ipcMain.handle('database:deleteResponsible', async (event, id) => {
        return await db.deleteResponsible(id);
    });
    
    ipcMain.handle('database:savePass', async (event, data) => {
        return await db.savePass(data);
    });
}

app.whenReady().then(() => {
    initDatabase();
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        if (db) {
            db.close();
        }
        app.quit();
    }
});