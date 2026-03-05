const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { app } = require('electron');

class Database {
    constructor() {
        // В режиме разработки используем локальную базу данных
        // В собранном приложении база будет в папке extraResources
        const dbPath = process.env.NODE_ENV === 'production' 
            ? path.join(process.resourcesPath, 'database.sqlite')
            : 'database.sqlite';
        
        this.db = new sqlite3.Database(dbPath, (err) => {
            if (err) {
                console.error('Ошибка открытия базы данных:', err);
            } else {
                console.log('Подключен к SQLite базе данных');
                this.initTables();
            }
        });
        
        this.isInitialized = false;
        this.initPromise = this.initTables();
    }

    async initTables() {
        return new Promise((resolve, reject) => {
            const queries = [
                `CREATE TABLE IF NOT EXISTS presenters (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL UNIQUE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`,
                
                `CREATE TABLE IF NOT EXISTS organizations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL UNIQUE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`,
                
                `CREATE TABLE IF NOT EXISTS vehicles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    brand TEXT NOT NULL,
                    number TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`,
                
                `CREATE TABLE IF NOT EXISTS responsibles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    position TEXT NOT NULL,
                    name TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`,
                
                `CREATE TABLE IF NOT EXISTS passes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    pass_number INTEGER NOT NULL UNIQUE,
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
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`,
                
                `CREATE TABLE IF NOT EXISTS settings (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    last_pass_number INTEGER DEFAULT 1,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )`
            ];

            let completed = 0;
            let hasError = false;

            queries.forEach(query => {
                this.db.run(query, (err) => {
                    completed++;
                    if (err && !hasError) {
                        hasError = true;
                        console.error('Ошибка создания таблицы:', err);
                        reject(err);
                    }
                    
                    if (completed === queries.length && !hasError) {
                        console.log('Все таблицы созданы успешно');
                        this.initializeSettings();
                        this.isInitialized = true;
                        resolve(true);
                    }
                });
            });
        });
    }

    async initializeSettings() {
        return new Promise((resolve, reject) => {
            // Сначала проверяем максимальный номер из существующих пропусков
            this.db.get('SELECT MAX(pass_number) as max_num FROM passes', (err, row) => {
                if (err) {
                    console.error('Ошибка получения максимального номера:', err);
                    reject(err);
                    return;
                }
                
                const maxPassNumber = row && row.max_num ? row.max_num : 0;
                const initialNumber = maxPassNumber + 1;
                
                // Вставляем или обновляем настройки
                this.db.run(
                    `INSERT OR REPLACE INTO settings (id, last_pass_number, updated_at) 
                     VALUES (1, ?, CURRENT_TIMESTAMP)`,
                    [initialNumber],
                    (err) => {
                        if (err) {
                            console.error('Ошибка инициализации настроек:', err);
                            reject(err);
                        } else {
                            console.log('Настройки инициализированы, начальный номер:', initialNumber);
                            resolve();
                        }
                    }
                );
            });
        });
    }

    async waitForInit() {
        if (!this.isInitialized) {
            await this.initPromise;
        }
    }

    // Метод для получения следующего номера пропуска
    async getNextPassNumber() {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.get('SELECT last_pass_number FROM settings WHERE id = 1', (err, row) => {
                if (err) {
                    console.error('Ошибка получения номера пропуска:', err);
                    reject(err);
                } else if (row) {
                    const nextNumber = row.last_pass_number;
                    console.log('Следующий номер пропуска:', nextNumber);
                    resolve(nextNumber);
                } else {
                    console.log('Настройки не найдены, используем 1');
                    resolve(1);
                }
            });
        });
    }

    // Метод для обновления номера пропуска после печати
    async updatePassNumber(newNumber) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run(
                'UPDATE settings SET last_pass_number = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1',
                [newNumber],
                function(err) {
                    if (err) {
                        console.error('Ошибка обновления номера пропуска:', err);
                        reject(err);
                    } else {
                        console.log('Номер пропуска обновлен:', newNumber);
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    // Методы для работы с предъявителями
    async getPresenters() {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM presenters ORDER BY name', (err, rows) => {
                if (err) {
                    console.error('Ошибка получения предъявителей:', err);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addPresenter(name) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('INSERT INTO presenters (name) VALUES (?)', [name], function(err) {
                if (err) {
                    console.error('Ошибка добавления предъявителя:', err);
                    reject(err);
                } else {
                    resolve({ id: this.lastID, name });
                }
            });
        });
    }

    async updatePresenter(id, name) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('UPDATE presenters SET name = ? WHERE id = ?', [name, id], function(err) {
                if (err) {
                    console.error('Ошибка обновления предъявителя:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    async deletePresenter(id) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('DELETE FROM presenters WHERE id = ?', [id], function(err) {
                if (err) {
                    console.error('Ошибка удаления предъявителя:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    // Методы для работы с организациями
    async getOrganizations() {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM organizations ORDER BY name', (err, rows) => {
                if (err) {
                    console.error('Ошибка получения организаций:', err);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addOrganization(name) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('INSERT INTO organizations (name) VALUES (?)', [name], function(err) {
                if (err) {
                    console.error('Ошибка добавления организации:', err);
                    reject(err);
                } else {
                    resolve({ id: this.lastID, name });
                }
            });
        });
    }

    async updateOrganization(id, name) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('UPDATE organizations SET name = ? WHERE id = ?', [name, id], function(err) {
                if (err) {
                    console.error('Ошибка обновления организации:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    async deleteOrganization(id) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('DELETE FROM organizations WHERE id = ?', [id], function(err) {
                if (err) {
                    console.error('Ошибка удаления организации:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    // Методы для работы с транспортом
    async getVehicles() {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM vehicles ORDER BY brand', (err, rows) => {
                if (err) {
                    console.error('Ошибка получения транспорта:', err);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addVehicle(data) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('INSERT INTO vehicles (brand, number) VALUES (?, ?)', 
                [data.brand, data.number], function(err) {
                if (err) {
                    console.error('Ошибка добавления транспорта:', err);
                    reject(err);
                } else {
                    resolve({ id: this.lastID, ...data });
                }
            });
        });
    }

    async updateVehicle(id, data) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('UPDATE vehicles SET brand = ?, number = ? WHERE id = ?', 
                [data.brand, data.number, id], function(err) {
                if (err) {
                    console.error('Ошибка обновления транспорта:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    async deleteVehicle(id) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('DELETE FROM vehicles WHERE id = ?', [id], function(err) {
                if (err) {
                    console.error('Ошибка удаления транспорта:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    // Методы для работы с ответственными
    async getResponsibles() {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM responsibles ORDER BY position', (err, rows) => {
                if (err) {
                    console.error('Ошибка получения ответственных:', err);
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addResponsible(data) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('INSERT INTO responsibles (position, name) VALUES (?, ?)', 
                [data.position, data.name], function(err) {
                if (err) {
                    console.error('Ошибка добавления ответственного:', err);
                    reject(err);
                } else {
                    resolve({ id: this.lastID, ...data });
                }
            });
        });
    }

    async updateResponsible(id, data) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('UPDATE responsibles SET position = ?, name = ? WHERE id = ?', 
                [data.position, data.name, id], function(err) {
                if (err) {
                    console.error('Ошибка обновления ответственного:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    async deleteResponsible(id) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.run('DELETE FROM responsibles WHERE id = ?', [id], function(err) {
                if (err) {
                    console.error('Ошибка удаления ответственного:', err);
                    reject(err);
                } else {
                    resolve({ changes: this.changes });
                }
            });
        });
    }

    // Метод для получения максимального номера пропуска (для обратной совместимости)
    async getMaxPassNumber() {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            this.db.get('SELECT MAX(pass_number) as max_number FROM passes', (err, row) => {
                if (err) {
                    console.error('Ошибка получения максимального номера пропуска:', err);
                    reject(err);
                } else {
                    resolve(row ? row.max_number : 0);
                }
            });
        });
    }

    // Сохранение пропуска с проверкой на дубликат
    async savePass(data) {
        await this.waitForInit();
        return new Promise((resolve, reject) => {
            // Сначала проверяем, существует ли уже пропуск с таким номером
            this.db.get('SELECT id FROM passes WHERE pass_number = ?', [data.pass_number], (err, row) => {
                if (err) {
                    console.error('Ошибка проверки существующего пропуска:', err);
                    reject(err);
                    return;
                }

                if (row) {
                    // Если пропуск существует, обновляем его
                    const query = `UPDATE passes SET 
                        presenter = ?, organization = ?, destination = ?, 
                        vehicle = ?, responsible = ?, tmc_name = ?, 
                        quantity = ?, permission = ?, date_day = ?, 
                        date_month = ?, date_year = ?
                        WHERE pass_number = ?`;
                    
                    const values = [
                        data.presenter || '',
                        data.organization || '',
                        data.destination || '',
                        data.vehicle || '',
                        data.responsible || '',
                        data.tmc_name || '',
                        data.quantity || '',
                        data.permission || 'вывоз',
                        data.date_day || '',
                        data.date_month || '',
                        data.date_year || '',
                        data.pass_number
                    ];
                    
                    console.log('Обновление существующего пропуска №', data.pass_number);
                    
                    this.db.run(query, values, function(err) {
                        if (err) {
                            console.error('Ошибка обновления пропуска:', err);
                            reject(err);
                        } else {
                            console.log('Пропуск обновлен, номер:', data.pass_number);
                            resolve({ id: data.pass_number, updated: true });
                        }
                    });
                } else {
                    // Если пропуска нет, создаем новый
                    const query = `INSERT INTO passes (
                        pass_number, presenter, organization, destination, 
                        vehicle, responsible, tmc_name, quantity, permission,
                        date_day, date_month, date_year
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
                    
                    const values = [
                        data.pass_number,
                        data.presenter || '',
                        data.organization || '',
                        data.destination || '',
                        data.vehicle || '',
                        data.responsible || '',
                        data.tmc_name || '',
                        data.quantity || '',
                        data.permission || 'вывоз',
                        data.date_day || '',
                        data.date_month || '',
                        data.date_year || ''
                    ];
                    
                    console.log('Сохранение нового пропуска №', data.pass_number);
                    
                    this.db.run(query, values, function(err) {
                        if (err) {
                            console.error('Ошибка сохранения пропуска:', err);
                            reject(err);
                        } else {
                            console.log('Пропуск сохранен, ID:', this.lastID);
                            resolve({ id: this.lastID });
                        }
                    });
                }
            });
        });
    }

    close() {
        this.db.close();
    }
}

module.exports = Database;