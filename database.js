const sqlite3 = require('sqlite3');

const seed = [
  ['site', 'г. Губкинский', 'г. Губкинский', 'ГУС'],
  ['site', 'УКПГ ГГП', 'ГГП (южн. купол)', 'УКПГ'],
  ['site', 'УППГ ГГП', 'ГГП (сев. купол)', 'УППГ'],
  ['site', 'ЗТГП', 'ЗТГП', 'ЗТГП'],
  ['person', 'Удалов И.С.', 'нач. уч. связи № 2 ГЦС УС', ''],
  ['person', 'Рахнянский Д.Е.', 'инженер ПЛС Управления связи', ''],
  ['person', 'Гордиец А.Ф.', 'инженер уч. связи № 2 ГЦС УС', '']
];

class Database {
  constructor(filename) {
    this.db = new sqlite3.Database(filename);
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => this.db.run(sql, params, function (error) {
      if (error) reject(error);
      else resolve(this.lastID);
    }));
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => this.db.all(sql, params, (error, rows) => {
      if (error) reject(error);
      else resolve(rows);
    }));
  }

  async init() {
    await this.run('BEGIN IMMEDIATE');
    try {
      await this.run('CREATE TABLE IF NOT EXISTS catalog (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL, code TEXT NOT NULL, UNIQUE(kind,name,detail))');
      await this.run('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      const initialized = await this.all("SELECT 1 FROM settings WHERE key='initialized'");
      if (!initialized.length) {
        for (const record of seed) await this.run('INSERT INTO catalog(kind,name,detail,code) VALUES(?,?,?,?)', record);
        await this.run("INSERT INTO settings VALUES('initialized','1')");
      }
      await this.run('COMMIT');
    } catch (error) {
      await this.run('ROLLBACK');
      throw error;
    }
  }

  catalog() {
    return this.all('SELECT * FROM catalog ORDER BY name,id');
  }

  async saveRecord({ id, kind, name, detail, code }) {
    if (!['person', 'site'].includes(kind)) throw new Error('Неизвестный справочник');
    const fields = [name, detail, code].map(value => String(value ?? '').trim());
    if (!fields[0] || !fields[1] || (kind === 'site' && !fields[2])) throw new Error('Заполните все поля карточки');
    if (fields.some(value => value.length > 200)) throw new Error('Слишком длинное значение');
    try {
      if (id) await this.run('UPDATE catalog SET name=?,detail=?,code=? WHERE id=? AND kind=?', [...fields, id, kind]);
      else await this.run('INSERT INTO catalog(name,detail,code,kind) VALUES(?,?,?,?)', [...fields, kind]);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT') throw new Error('Такая карточка уже есть в справочнике');
      throw error;
    }
  }

  removeRecord(id) {
    return this.run('DELETE FROM catalog WHERE id=?', [id]);
  }

  async draft() {
    const [row] = await this.all("SELECT value FROM settings WHERE key='draft'");
    return row ? JSON.parse(row.value) : null;
  }

  saveDraft(data) {
    return this.run("INSERT OR REPLACE INTO settings(key,value) VALUES('draft',?)", [JSON.stringify(data)]);
  }
}

module.exports = Database;

