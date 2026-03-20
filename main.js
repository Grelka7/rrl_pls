const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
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

// Инициализация базы данных
function initDatabase() {
    db = new Database();
    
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

    // ========== НОВЫЕ ОБРАБОТЧИКИ ДЛЯ ИСТОРИИ ПРОПУСКОВ ==========
    
    // Получить последние пропуски
    ipcMain.handle('database:getRecentPasses', async (event, limit = 50) => {
        try {
            const result = await db.getRecentPasses(limit);
            return result || [];
        } catch (error) {
            console.error('Ошибка в обработчике getRecentPasses:', error);
            return [];
        }
    });

    // Получить пропуск по ID
    ipcMain.handle('database:getPassById', async (event, id) => {
        try {
            const result = await db.getPassById(id);
            return result || null;
        } catch (error) {
            console.error('Ошибка в обработчике getPassById:', error);
            return null;
        }
    });

    // Получить все пропуски с пагинацией
    ipcMain.handle('database:getAllPasses', async (event, page = 1, limit = 50) => {
        try {
            const result = await db.getAllPasses(page, limit);
            return result || { passes: [], total: 0 };
        } catch (error) {
            console.error('Ошибка в обработчике getAllPasses:', error);
            return { passes: [], total: 0 };
        }
    });

    // Поиск пропусков
    ipcMain.handle('database:searchPasses', async (event, searchTerm) => {
        try {
            const result = await db.searchPasses(searchTerm);
            return result || [];
        } catch (error) {
            console.error('Ошибка в обработчике searchPasses:', error);
            return [];
        }
    });

    // Удалить пропуск
    ipcMain.handle('database:deletePass', async (event, id) => {
        try {
            const result = await db.deletePass(id);
            return result || { changes: 0 };
        } catch (error) {
            console.error('Ошибка в обработчике deletePass:', error);
            return { changes: 0, error: error.message };
        }
    });

    // Обновить пропуск
    ipcMain.handle('database:updatePass', async (event, id, data) => {
        try {
            const result = await db.updatePass(id, data);
            return result || { changes: 0 };
        } catch (error) {
            console.error('Ошибка в обработчике updatePass:', error);
            return { changes: 0, error: error.message };
        }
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