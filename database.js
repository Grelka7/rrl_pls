const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
    constructor() {
        this.db = new sqlite3.Database(path.join(__dirname, 'data.db'), (err) => {
            if (err) {
                console.error('Ошибка открытия базы данных:', err);
            } else {
                console.log('База данных открыта успешно');
                this.init();
            }
        });
    }

    // Инициализация таблиц
    init() {
        // Таблица для хранения последнего номера пропуска
        this.db.run(`
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT
            )
        `);

        // Таблица предъявителей
        this.db.run(`
            CREATE TABLE IF NOT EXISTS presenters (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL
            )
        `);

        // Таблица организаций
        this.db.run(`
            CREATE TABLE IF NOT EXISTS organizations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL
            )
        `);

        // Таблица транспорта
        this.db.run(`
            CREATE TABLE IF NOT EXISTS vehicles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                brand TEXT NOT NULL,
                number TEXT NOT NULL
            )
        `);

        // Таблица ответственных
        this.db.run(`
            CREATE TABLE IF NOT EXISTS responsibles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                position TEXT NOT NULL,
                name TEXT NOT NULL
            )
        `);

        // Таблица пропусков
        this.db.run(`
            CREATE TABLE IF NOT EXISTS passes (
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
            )
        `, (err) => {
            if (err) {
                console.error('Ошибка создания таблицы passes:', err);
            } else {
                console.log('Таблицы созданы или уже существуют');
            }
        });

        // Устанавливаем начальное значение номера, если его нет
        this.db.get('SELECT value FROM settings WHERE key = "last_pass_number"', (err, row) => {
            if (!row) {
                this.db.run('INSERT INTO settings (key, value) VALUES (?, ?)', ['last_pass_number', '1']);
            }
        });
    }

    // ========== МЕТОДЫ ДЛЯ НОМЕРОВ ПРОПУСКОВ ==========

    async getNextPassNumber() {
        return new Promise((resolve, reject) => {
            this.db.get('SELECT value FROM settings WHERE key = "last_pass_number"', (err, row) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(row ? parseInt(row.value) : 1);
                }
            });
        });
    }

    async updatePassNumber(newNumber) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'UPDATE settings SET value = ? WHERE key = "last_pass_number"',
                [newNumber.toString()],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    async getMaxPassNumber() {
        return new Promise((resolve, reject) => {
            this.db.get('SELECT MAX(CAST(value AS INTEGER)) as max FROM settings WHERE key = "last_pass_number"', (err, row) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(row ? row.max || 0 : 0);
                }
            });
        });
    }

    // ========== МЕТОДЫ ДЛЯ ПРЕДЪЯВИТЕЛЕЙ ==========

    async getPresenters() {
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM presenters ORDER BY name', (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addPresenter(name) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'INSERT INTO presenters (name) VALUES (?)',
                [name],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ id: this.lastID });
                    }
                }
            );
        });
    }

    async updatePresenter(id, name) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'UPDATE presenters SET name = ? WHERE id = ?',
                [name, id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    async deletePresenter(id) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'DELETE FROM presenters WHERE id = ?',
                [id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    // ========== МЕТОДЫ ДЛЯ ОРГАНИЗАЦИЙ ==========

    async getOrganizations() {
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM organizations ORDER BY name', (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addOrganization(name) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'INSERT INTO organizations (name) VALUES (?)',
                [name],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ id: this.lastID });
                    }
                }
            );
        });
    }

    async updateOrganization(id, name) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'UPDATE organizations SET name = ? WHERE id = ?',
                [name, id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    async deleteOrganization(id) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'DELETE FROM organizations WHERE id = ?',
                [id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    // ========== МЕТОДЫ ДЛЯ ТРАНСПОРТА ==========

    async getVehicles() {
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM vehicles ORDER BY brand', (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addVehicle(data) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'INSERT INTO vehicles (brand, number) VALUES (?, ?)',
                [data.brand, data.number],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ id: this.lastID });
                    }
                }
            );
        });
    }

    async updateVehicle(id, data) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'UPDATE vehicles SET brand = ?, number = ? WHERE id = ?',
                [data.brand, data.number, id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    async deleteVehicle(id) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'DELETE FROM vehicles WHERE id = ?',
                [id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    // ========== МЕТОДЫ ДЛЯ ОТВЕТСТВЕННЫХ ==========

    async getResponsibles() {
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM responsibles ORDER BY position', (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows);
                }
            });
        });
    }

    async addResponsible(data) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'INSERT INTO responsibles (position, name) VALUES (?, ?)',
                [data.position, data.name],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ id: this.lastID });
                    }
                }
            );
        });
    }

    async updateResponsible(id, data) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'UPDATE responsibles SET position = ?, name = ? WHERE id = ?',
                [data.position, data.name, id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    async deleteResponsible(id) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'DELETE FROM responsibles WHERE id = ?',
                [id],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    // ========== МЕТОДЫ ДЛЯ ПРОПУСКОВ ==========

    async savePass(data) {
        return new Promise((resolve, reject) => {
            this.db.run(
                `INSERT INTO passes (
                    pass_number, presenter, organization, destination, vehicle,
                    responsible, tmc_name, quantity, permission,
                    date_day, date_month, date_year
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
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
                ],
                function(err) {
                    if (err) {
                        reject(err);
                    } else {
                        resolve({ id: this.lastID });
                    }
                }
            );
        });
    }

    // ========== НОВЫЕ МЕТОДЫ ДЛЯ ИСТОРИИ ПРОПУСКОВ ==========

    async getRecentPasses(limit = 50) {
        return new Promise((resolve, reject) => {
            this.db.all(
                `SELECT * FROM passes 
                 ORDER BY id DESC 
                 LIMIT ?`,
                [limit],
                (err, rows) => {
                    if (err) {
                        console.error('Ошибка получения истории пропусков:', err);
                        reject(err);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
    }

    async getPassById(id) {
        return new Promise((resolve, reject) => {
            this.db.get(
                'SELECT * FROM passes WHERE id = ?',
                [id],
                (err, row) => {
                    if (err) {
                        console.error('Ошибка получения пропуска по ID:', err);
                        reject(err);
                    } else {
                        resolve(row);
                    }
                }
            );
        });
    }

    async getAllPasses(page = 1, limit = 50) {
        const offset = (page - 1) * limit;
        
        return new Promise((resolve, reject) => {
            this.db.all(
                `SELECT * FROM passes 
                 ORDER BY id DESC 
                 LIMIT ? OFFSET ?`,
                [limit, offset],
                (err, rows) => {
                    if (err) {
                        console.error('Ошибка получения всех пропусков:', err);
                        reject(err);
                    } else {
                        // Получаем общее количество
                        this.db.get(
                            'SELECT COUNT(*) as total FROM passes',
                            [],
                            (countErr, countRow) => {
                                if (countErr) {
                                    console.error('Ошибка подсчета пропусков:', countErr);
                                    resolve({ passes: rows || [], total: 0 });
                                } else {
                                    resolve({ 
                                        passes: rows || [], 
                                        total: countRow ? countRow.total : 0 
                                    });
                                }
                            }
                        );
                    }
                }
            );
        });
    }

    async searchPasses(searchTerm) {
        const term = `%${searchTerm}%`;
        
        return new Promise((resolve, reject) => {
            this.db.all(
                `SELECT * FROM passes 
                 WHERE pass_number LIKE ? 
                    OR presenter LIKE ? 
                    OR organization LIKE ? 
                    OR tmc_name LIKE ? 
                    OR vehicle LIKE ? 
                    OR responsible LIKE ?
                 ORDER BY id DESC 
                 LIMIT 100`,
                [term, term, term, term, term, term],
                (err, rows) => {
                    if (err) {
                        console.error('Ошибка поиска пропусков:', err);
                        reject(err);
                    } else {
                        resolve(rows || []);
                    }
                }
            );
        });
    }

    async deletePass(id) {
        return new Promise((resolve, reject) => {
            this.db.run(
                'DELETE FROM passes WHERE id = ?',
                [id],
                function(err) {
                    if (err) {
                        console.error('Ошибка удаления пропуска:', err);
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    async updatePass(id, data) {
        const {
            pass_number,
            presenter,
            organization,
            destination,
            vehicle,
            responsible,
            tmc_name,
            quantity,
            permission,
            date_day,
            date_month,
            date_year
        } = data;

        return new Promise((resolve, reject) => {
            this.db.run(
                `UPDATE passes SET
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
                 WHERE id = ?`,
                [
                    pass_number,
                    presenter,
                    organization,
                    destination,
                    vehicle,
                    responsible,
                    tmc_name,
                    quantity,
                    permission,
                    date_day,
                    date_month,
                    date_year,
                    id
                ],
                function(err) {
                    if (err) {
                        console.error('Ошибка обновления пропуска:', err);
                        reject(err);
                    } else {
                        resolve({ changes: this.changes });
                    }
                }
            );
        });
    }

    // Закрытие базы данных
    close() {
        this.db.close((err) => {
            if (err) {
                console.error('Ошибка закрытия базы данных:', err);
            } else {
                console.log('База данных закрыта');
            }
        });
    }
}

module.exports = Database;