const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const Database = require('./database');

let mainWindow;
let db;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 479,
        height: 774,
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
    
    // Открываем DevTools для отладки (раскомментируйте при необходимости)
    // mainWindow.webContents.openDevTools();
}

// В main.js, измените initDatabase функцию:
function initDatabase() {
    try {
        db = new Database();
        
        // Ждем инициализации базы данных
        db.initPromise.then(() => {
            console.log('База данных инициализирована успешно');
            
            // Все обработчики регистрируем здесь, после инициализации
            registerHandlers();
        }).catch(err => {
            console.error('Ошибка инициализации базы данных:', err);
        });
    } catch (error) {
        console.error('Критическая ошибка инициализации базы данных:', error);
    }
}

function registerHandlers() {
    // Обработчики для номеров пропусков
    ipcMain.handle('database:getNextPassNumber', async () => {
        return await db.getNextPassNumber();
    });
    
    ipcMain.handle('database:updatePassNumber', async (event, newNumber) => {
        return await db.updatePassNumber(newNumber);
    });
    
    ipcMain.handle('database:getMaxPassNumber', async () => {
        return await db.getMaxPassNumber();
    });
    
    // Обработчики для предъявителей
    ipcMain.handle('database:getPresenters', async () => {
        return await db.getPresenters();
    });
    
    ipcMain.handle('database:addPresenter', async (event, name) => {
        return await db.addPresenter(name);
    });
    
    ipcMain.handle('database:updatePresenter', async (event, id, name) => {
        return await db.updatePresenter(id, name);
    });
    
    ipcMain.handle('database:deletePresenter', async (event, id) => {
        return await db.deletePresenter(id);
    });
    
    // Обработчики для организаций
    ipcMain.handle('database:getOrganizations', async () => {
        return await db.getOrganizations();
    });
    
    ipcMain.handle('database:addOrganization', async (event, name) => {
        return await db.addOrganization(name);
    });
    
    ipcMain.handle('database:updateOrganization', async (event, id, name) => {
        return await db.updateOrganization(id, name);
    });
    
    ipcMain.handle('database:deleteOrganization', async (event, id) => {
        return await db.deleteOrganization(id);
    });
    
    // Обработчики для транспорта
    ipcMain.handle('database:getVehicles', async () => {
        return await db.getVehicles();
    });
    
    ipcMain.handle('database:addVehicle', async (event, data) => {
        return await db.addVehicle(data);
    });
    
    ipcMain.handle('database:updateVehicle', async (event, id, data) => {
        return await db.updateVehicle(id, data);
    });
    
    ipcMain.handle('database:deleteVehicle', async (event, id) => {
        return await db.deleteVehicle(id);
    });
    
    // Обработчики для ответственных
    ipcMain.handle('database:getResponsibles', async () => {
        return await db.getResponsibles();
    });
    
    ipcMain.handle('database:addResponsible', async (event, data) => {
        return await db.addResponsible(data);
    });
    
    ipcMain.handle('database:updateResponsible', async (event, id, data) => {
        return await db.updateResponsible(id, data);
    });
    
    ipcMain.handle('database:deleteResponsible', async (event, id) => {
        return await db.deleteResponsible(id);
    });
    
    // Обработчики для пропусков
    ipcMain.handle('database:savePass', async (event, data) => {
        return await db.savePass(data);
    });
    
    ipcMain.handle('database:getRecentPasses', async (event, limit = 50) => {
        return await db.getRecentPasses(limit);
    });
    
    ipcMain.handle('database:getPassById', async (event, id) => {
        return await db.getPassById(id);
    });
    
    ipcMain.handle('database:getAllPasses', async (event, page = 1, limit = 50) => {
        return await db.getAllPasses(page, limit);
    });
    
    ipcMain.handle('database:searchPasses', async (event, searchTerm) => {
        return await db.searchPasses(searchTerm);
    });
    
    ipcMain.handle('database:deletePass', async (event, id) => {
        return await db.deletePass(id);
    });
    
    ipcMain.handle('database:updatePass', async (event, id, data) => {
        return await db.updatePass(id, data);
    });
    
    console.log('Все обработчики базы данных зарегистрированы');
}

app.whenReady().then(() => {
    // Небольшая задержка для гарантии инициализации
    setTimeout(() => {
        initDatabase();
        createWindow();
    }, 100);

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