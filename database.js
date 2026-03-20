const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

class Database {
    constructor() {
        // Определяем путь к базе данных в зависимости от окружения
        let dbPath;
        
        if (app.isPackaged) {
            const userDataPath = app.getPath('userData');
            dbPath = path.join(userDataPath, 'data.db');
            console.log('Собранное приложение, путь к БД:', dbPath);
        } else {
            dbPath = path.join(__dirname, 'data.db');
            console.log('Режим разработки, путь к БД:', dbPath);
        }
        
        // Создаем директорию если её нет
        const dbDir = path.dirname(dbPath);
        if (!fs.existsSync(dbDir)) {
            fs.mkdirSync(dbDir, { recursive: true });
        }
        
        this.db = new sqlite3.Database(dbPath);
        this.initPromise = this.init();
    }

    // Инициализация таблиц
    async init() {
        console.log('Начинаем инициализацию таблиц...');
        
        return new Promise((resolve, reject) => {
            this.db.serialize(() => {
                // Создаем таблицы с проверкой на существование
                this.db.run(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`);
                this.db.run(`CREATE TABLE IF NOT EXISTS presenters (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`);
                this.db.run(`CREATE TABLE IF NOT EXISTS organizations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)`);
                this.db.run(`CREATE TABLE IF NOT EXISTS vehicles (id INTEGER PRIMARY KEY AUTOINCREMENT, brand TEXT NOT NULL, number TEXT NOT NULL)`);
                this.db.run(`CREATE TABLE IF NOT EXISTS responsibles (id INTEGER PRIMARY KEY AUTOINCREMENT, position TEXT NOT NULL, name TEXT NOT NULL)`);
                this.db.run(`CREATE TABLE IF NOT EXISTS passes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    pass_number INTEGER,
                    presenter TEXT,
                    organization TEXT,
                    destination TEXT,
                    vehicle TEXT,
                    responsible TEXT,
                    tmc_name TEXT,
                    quantity TEXT,
                    permission TEXT,
                    date_day TEXT,
                    date_month TEXT,
                    date_year TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )`);
                
                // Проверяем наличие начального номера
                this.db.get('SELECT value FROM settings WHERE key = ?', ['last_pass_number'], (err, row) => {
                    if (err) {
                        console.error('Ошибка проверки настроек:', err);
                        resolve();
                        return;
                    }
                    
                    if (!row) {
                        this.db.run('INSERT INTO settings (key, value) VALUES (?, ?)', ['last_pass_number', '1'], (err) => {
                            if (err) {
                                console.error('Ошибка установки начального номера:', err);
                            } else {
                                console.log('Установлен начальный номер пропуска: 1');
                            }
                            resolve();
                        });
                    } else {
                        console.log('Настройки уже существуют, номер пропуска:', row.value);
                        resolve();
                    }
                });
            });
        });
    }

    // Универсальный метод для выполнения запросов
    async runQuery(sql, params = []) {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function(err) {
                if (err) {
                    console.error('Ошибка выполнения запроса:', sql, err);
                    reject(err);
                } else {
                    resolve({ lastID: this.lastID, changes: this.changes });
                }
            });
        });
    }

    async getQuery(sql, params = []) {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.get(sql, params, (err, row) => {
                if (err) {
                    console.error('Ошибка выполнения запроса:', sql, err);
                    reject(err);
                } else {
                    resolve(row);
                }
            });
        });
    }

    async allQuery(sql, params = []) {
        await this.initPromise;
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) {
                    console.error('Ошибка выполнения запроса:', sql, err);
                    reject(err);
                } else {
                    resolve(rows || []);
                }
            });
        });
    }

    // ========== МЕТОДЫ ДЛЯ НОМЕРОВ ПРОПУСКОВ ==========
    async getNextPassNumber() {
        try {
            const row = await this.getQuery('SELECT value FROM settings WHERE key = ?', ['last_pass_number']);
            return row ? parseInt(row.value) : 1;
        } catch (error) {
            console.error('Ошибка получения номера пропуска:', error);
            return 1;
        }
    }

    async updatePassNumber(newNumber) {
        try {
            const result = await this.runQuery('UPDATE settings SET value = ? WHERE key = ?', [newNumber.toString(), 'last_pass_number']);
            console.log('Номер пропуска обновлен на:', newNumber);
            return result;
        } catch (error) {
            console.error('Ошибка обновления номера пропуска:', error);
            return { changes: 0 };
        }
    }

    async getMaxPassNumber() {
        try {
            const row = await this.getQuery('SELECT MAX(pass_number) as max FROM passes');
            return row ? row.max || 0 : 0;
        } catch (error) {
            console.error('Ошибка получения максимального номера:', error);
            return 0;
        }
    }

    // ========== МЕТОДЫ ДЛЯ ПРЕДЪЯВИТЕЛЕЙ ==========
    async getPresenters() {
        try {
            return await this.allQuery('SELECT * FROM presenters ORDER BY name');
        } catch (error) {
            console.error('Ошибка получения предъявителей:', error);
            return [];
        }
    }

    async addPresenter(name) {
        return await this.runQuery('INSERT INTO presenters (name) VALUES (?)', [name]);
    }

    async updatePresenter(id, name) {
        return await this.runQuery('UPDATE presenters SET name = ? WHERE id = ?', [name, id]);
    }

    async deletePresenter(id) {
        return await this.runQuery('DELETE FROM presenters WHERE id = ?', [id]);
    }

    // ========== МЕТОДЫ ДЛЯ ОРГАНИЗАЦИЙ ==========
    async getOrganizations() {
        try {
            return await this.allQuery('SELECT * FROM organizations ORDER BY name');
        } catch (error) {
            console.error('Ошибка получения организаций:', error);
            return [];
        }
    }

    async addOrganization(name) {
        return await this.runQuery('INSERT INTO organizations (name) VALUES (?)', [name]);
    }

    async updateOrganization(id, name) {
        return await this.runQuery('UPDATE organizations SET name = ? WHERE id = ?', [name, id]);
    }

    async deleteOrganization(id) {
        return await this.runQuery('DELETE FROM organizations WHERE id = ?', [id]);
    }

    // ========== МЕТОДЫ ДЛЯ ТРАНСПОРТА ==========
    async getVehicles() {
        try {
            return await this.allQuery('SELECT * FROM vehicles ORDER BY brand');
        } catch (error) {
            console.error('Ошибка получения транспорта:', error);
            return [];
        }
    }

    async addVehicle(data) {
        return await this.runQuery('INSERT INTO vehicles (brand, number) VALUES (?, ?)', [data.brand, data.number]);
    }

    async updateVehicle(id, data) {
        return await this.runQuery('UPDATE vehicles SET brand = ?, number = ? WHERE id = ?', [data.brand, data.number, id]);
    }

    async deleteVehicle(id) {
        return await this.runQuery('DELETE FROM vehicles WHERE id = ?', [id]);
    }

    // ========== МЕТОДЫ ДЛЯ ОТВЕТСТВЕННЫХ ==========
    async getResponsibles() {
        try {
            return await this.allQuery('SELECT * FROM responsibles ORDER BY position');
        } catch (error) {
            console.error('Ошибка получения ответственных:', error);
            return [];
        }
    }

    async addResponsible(data) {
        return await this.runQuery('INSERT INTO responsibles (position, name) VALUES (?, ?)', [data.position, data.name]);
    }

    async updateResponsible(id, data) {
        return await this.runQuery('UPDATE responsibles SET position = ?, name = ? WHERE id = ?', [data.position, data.name, id]);
    }

    async deleteResponsible(id) {
        return await this.runQuery('DELETE FROM responsibles WHERE id = ?', [id]);
    }

    // ========== МЕТОДЫ ДЛЯ ПРОПУСКОВ ==========
    async savePass(data) {
        console.log('Сохранение пропуска с номером:', data.pass_number);
        
        const sql = `INSERT INTO passes (
            pass_number, presenter, organization, destination, vehicle,
            responsible, tmc_name, quantity, permission,
            date_day, date_month, date_year
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
        
        const params = [
            data.pass_number,
            data.presenter,
            data.organization,
            data.destination,
            data.vehicle,
            data.responsible,
            data.tmc_name,
            data.quantity,
            data.permission,
            data.date_day,
            data.date_month,
            data.date_year
        ];
        
        try {
            const result = await this.runQuery(sql, params);
            console.log('Пропуск сохранен с ID:', result.lastID);
            return result;
        } catch (error) {
            console.error('Ошибка сохранения пропуска:', error);
            throw error;
        }
    }

    async getRecentPasses(limit = 50) {
        try {
            return await this.allQuery('SELECT * FROM passes ORDER BY id DESC LIMIT ?', [limit]);
        } catch (error) {
            console.error('Ошибка получения истории пропусков:', error);
            return [];
        }
    }

    async getPassById(id) {
        try {
            return await this.getQuery('SELECT * FROM passes WHERE id = ?', [id]);
        } catch (error) {
            console.error('Ошибка получения пропуска по ID:', error);
            return null;
        }
    }

    async getAllPasses(page = 1, limit = 50) {
        const offset = (page - 1) * limit;
        
        try {
            const passes = await this.allQuery('SELECT * FROM passes ORDER BY id DESC LIMIT ? OFFSET ?', [limit, offset]);
            const countRow = await this.getQuery('SELECT COUNT(*) as total FROM passes');
            return { passes: passes || [], total: countRow ? countRow.total : 0 };
        } catch (error) {
            console.error('Ошибка получения всех пропусков:', error);
            return { passes: [], total: 0 };
        }
    }

    async searchPasses(searchTerm) {
        const term = `%${searchTerm}%`;
        const sql = `SELECT * FROM passes 
            WHERE pass_number LIKE ? 
            OR presenter LIKE ? 
            OR organization LIKE ? 
            OR tmc_name LIKE ? 
            OR vehicle LIKE ? 
            OR responsible LIKE ?
            ORDER BY id DESC LIMIT 100`;
        
        try {
            return await this.allQuery(sql, [term, term, term, term, term, term]);
        } catch (error) {
            console.error('Ошибка поиска пропусков:', error);
            return [];
        }
    }

    async deletePass(id) {
        return await this.runQuery('DELETE FROM passes WHERE id = ?', [id]);
    }

    async updatePass(id, data) {
        const sql = `UPDATE passes SET
            pass_number = ?,
            presenter = ?,
            organization = ?,
            destination = ?,
            vehicle = ?,
            responsible = ?,
            tmc_name = ?,
            quantity = ?,
            permission = ?,
            date_day = ?,
            date_month = ?,
            date_year = ?
        WHERE id = ?`;
        
        const params = [
            data.pass_number,
            data.presenter,
            data.organization,
            data.destination,
            data.vehicle,
            data.responsible,
            data.tmc_name,
            data.quantity,
            data.permission,
            data.date_day,
            data.date_month,
            data.date_year,
            id
        ];
        
        return await this.runQuery(sql, params);
    }

    // Закрытие базы данных
    close() {
        if (this.db) {
            this.db.close((err) => {
                if (err) {
                    console.error('Ошибка закрытия базы данных:', err);
                } else {
                    console.log('База данных закрыта');
                }
            });
        }
    }
}

module.exports = Database;