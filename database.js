const sqlite3 = require('sqlite3');
const importedProtocols = require('./imported-protocols.json');
const microImport = require('./micro-import.json');
const mikImport = require('./mik-import.json');

const seed = [
  ['site', 'г. Губкинский', 'г. Губкинский', 'ГУС'],
  ['site', 'УКПГ ГГП', 'ГГП (южн. купол)', 'УКПГ'],
  ['site', 'УППГ ГГП', 'ГГП (сев. купол)', 'УППГ'],
  ['site', 'ЗТГП', 'ЗТГП', 'ЗТГП'],
  ['person', 'Удалов И.С.', 'нач. уч. связи № 2 ГЦС УС', ''],
  ['person', 'Рахнянский Д.Е.', 'инженер ПЛС Управления связи', ''],
  ['person', 'Гордиец А.Ф.', 'инженер уч. связи № 2 ГЦС УС', ''],
  ['person', 'Амплеев И.А.', 'начальник уч. № 3 ГЦС УС', ''],
  ['person', 'Беспечанский А.В.', 'инженер ГУС', ''],
  ['person', 'Габдуллин Э.Р.', 'инженер ПЛС УС', ''],
  ['person', 'Габрель В.К.', 'электромеханик связи ВяГП', ''],
  ['person', 'Головченко А.Н.', 'инженер уч. № 3 ГЦС УС', ''],
  ['person', 'Иванов Д.В.', 'инженер уч. связи № 1 ГЦС УС', ''],
  ['person', 'Кулиничев А.А.', 'инженер ПЛС УС', ''],
  ['person', 'Лапин В.М.', 'начальник ПЛС', ''],
  ['person', 'Лобанов О.Н.', 'начальник Губкинского узла связи', ''],
  ['person', 'Попович Ю.В.', 'начальник уч. связи № 1 ГЦС УС', ''],
  ['person', 'Редько С.В.', 'начальник уч. связи № 1 ГЦС УС', ''],
  ['person', 'Зинуров Т.Н.', 'и.о. начальника уч. № 1 НЦС', '']
];

const personKey = name => String(name ?? '').normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[.\s]/g, '');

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
      await this.run('CREATE TABLE IF NOT EXISTS inspections (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, date TEXT NOT NULL, data TEXT NOT NULL)');
      const columns = await this.all('PRAGMA table_info(catalog)');
      if (!columns.some(column => column.name === 'equipment')) {
        await this.run("ALTER TABLE catalog ADD COLUMN equipment TEXT NOT NULL DEFAULT 'tn'");
      }
      const catalogDefinition = await this.all("SELECT sql FROM sqlite_master WHERE type='table' AND name='catalog'");
      if (!catalogDefinition[0].sql.includes('UNIQUE(kind,name,detail,equipment)')) {
        await this.run('CREATE TABLE catalog_new (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, name TEXT NOT NULL, detail TEXT NOT NULL, code TEXT NOT NULL, equipment TEXT NOT NULL DEFAULT \'tn\', UNIQUE(kind,name,detail,equipment))');
        await this.run('INSERT INTO catalog_new(id,kind,name,detail,code,equipment) SELECT id,kind,name,detail,code,equipment FROM catalog');
        await this.run('DROP TABLE catalog');
        await this.run('ALTER TABLE catalog_new RENAME TO catalog');
      }
      const initialized = await this.all("SELECT 1 FROM settings WHERE key='initialized'");
      if (!initialized.length) {
        for (const record of seed) await this.run('INSERT INTO catalog(kind,name,detail,code) VALUES(?,?,?,?)', record);
        await this.run("INSERT INTO settings VALUES('initialized','1')");
      }
      if (!(await this.all("SELECT 1 FROM settings WHERE key='employees-import-v1'")).length) {
        const known = new Set((await this.all("SELECT name FROM catalog WHERE kind='person'")).map(person => personKey(person.name)));
        for (const [, name, detail] of seed.filter(record => record[0] === 'person')) {
          const key = personKey(name);
          if (known.has(key)) continue;
          await this.run("INSERT INTO catalog(kind,name,detail,code) VALUES('person',?,?, '')", [name, detail]);
          known.add(key);
        }
        await this.run("INSERT INTO settings(key,value) VALUES('employees-import-v1','1')");
      }
      await this.run('CREATE TABLE IF NOT EXISTS intervals (id INTEGER PRIMARY KEY, equipment TEXT NOT NULL, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL, template_idx INTEGER NOT NULL, parameters TEXT NOT NULL, UNIQUE(equipment,left_id,right_id))');
      if (!(await this.all("SELECT 1 FROM settings WHERE key='intervals-initialized'")).length) {
        await this.seedIntervals();
        await this.run("INSERT INTO settings VALUES('intervals-initialized','1')");
      }
      if (!(await this.all("SELECT 1 FROM settings WHERE key='protocol-import-v1'")).length) {
        // Replace the previous Mini-Link TN samples with all source protocol intervals.
        await this.run("DELETE FROM intervals WHERE equipment='tn'");
        await this.run("DELETE FROM catalog WHERE kind='site' AND equipment='tn'");
        const nodeIds = new Map();
        for (const section of importedProtocols) {
          for (const rawName of section.nodes) {
            const name = String(rawName).trim();
            if (!name || nodeIds.has(name)) continue;
            const code = name.replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 25) || 'TN';
            const id = await this.run("INSERT INTO catalog(kind,equipment,name,detail,code) VALUES('site','tn',?,?,?)", [name, name, code]);
            nodeIds.set(name, id);
          }
        }
        for (const [index, section] of importedProtocols.entries()) {
          const values = {};
          for (const row of section.paramRows) row.addresses.forEach((address, i) => {
            const value = row.values[i];
            if (value !== undefined && !(typeof value === 'string' && value.startsWith('='))) values[address] = value;
          });
          for (const row of section.counterRows) row.values.forEach(item => { values[item.address] = item.value; });
          for (const row of section.checkRows) row.marks.forEach(item => { values[item.address] = item.value; });
          if (section.commentRow) {
            for (const [address, value] of Object.entries(section.cells)) {
              const row = Number(address.match(/^A(\d+)$/)?.[1]);
              if (row > section.commentRow && row <= section.commentRow + 4) values[address] = value;
            }
          }
          const left = nodeIds.get(String(section.nodes[0]).trim());
          const right = nodeIds.get(String(section.nodes[1]).trim());
          const parameters = { ...section, values, comment:section.comment || '' };
          await this.run('INSERT INTO intervals(equipment,left_id,right_id,template_idx,parameters) VALUES(?,?,?,?,?)',
            ['tn', left, right, index, JSON.stringify(parameters)]);
        }
        const people = await this.all("SELECT id FROM catalog WHERE kind='person' ORDER BY id LIMIT 3");
        const personIds = people.map(person => person.id);
        const today = new Date();
        const date = [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'), String(today.getDate()).padStart(2,'0')].join('-');
        const initialForm = { equipment:'tn', date, worker:personIds[1] || personIds[0] || 0, worker2:0,
          people:[personIds[0] || 0,personIds[1] || 0,personIds[2] || 0], segments:[],
          conclusion:'Проверка выполнена по параметрам исходных протоколов.' };
        await this.run("INSERT OR REPLACE INTO settings(key,value) VALUES('draft:tn',?)", [JSON.stringify(initialForm)]);
        await this.run("INSERT INTO settings(key,value) VALUES('protocol-import-v1','1')");
      }
      if (!(await this.all("SELECT 1 FROM settings WHERE key='micro-import-v1'")).length) {
        // Replace the previous Micro Link GS samples with the six source intervals.
        await this.run("DELETE FROM intervals WHERE equipment='micro'");
        await this.run("DELETE FROM catalog WHERE kind='site' AND equipment='micro'");
        const nodeIds = new Map();
        const details = { UPPG:'Муравленковское УППГ', KGP:'КГП (вост. купол)' };
        for (const section of microImport.segments) {
          for (const rawName of [section.left, section.right]) {
            const name = String(rawName).trim();
            if (!name || nodeIds.has(name)) continue;
            const match = /^GMP(\d+)([AB])$/.exec(name);
            const detail = details[name] || (match ? 'ГМП-' + match[1] + match[2] : name);
            const code = name.slice(0, 25);
            const id = await this.run("INSERT INTO catalog(kind,equipment,name,detail,code) VALUES('site','micro',?,?,?)", [name, detail, code]);
            nodeIds.set(name, id);
          }
        }
        const sourceModel = require('./equipment-data.json').micro;
        for (const [index, section] of microImport.segments.entries()) {
          const base = sourceModel.segments[index];
          const parameters = { ...base, readings:section.readings, cables:section.cables, comment:section.comment,
            sourceProtocol:'micro-gs-2025', sourceDate:section.sourceDate, sourceWorker:section.sourceWorker };
          await this.run('INSERT INTO intervals(equipment,left_id,right_id,template_idx,parameters) VALUES(?,?,?,?,?)',
            ['micro', nodeIds.get(section.left), nodeIds.get(section.right), index, JSON.stringify(parameters)]);
        }
        const today = new Date();
        const date = [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'), String(today.getDate()).padStart(2,'0')].join('-');
        const people = await this.all("SELECT id FROM catalog WHERE kind='person' ORDER BY id LIMIT 3");
        const personIds = people.map(person => person.id);
        const initialForm = { equipment:'micro', date, worker:personIds[1] || personIds[0] || 0, worker2:0,
          people:[personIds[0] || 0,personIds[1] || 0,personIds[2] || 0], segments:[],
          conclusion:'Проверка выполнена по параметрам исходного протокола Micro Link G-S.' };
        await this.run("INSERT OR REPLACE INTO settings(key,value) VALUES('draft:micro',?)", [JSON.stringify(initialForm)]);
        await this.run("INSERT INTO settings(key,value) VALUES('micro-import-v1','1')");
      }
      if (!(await this.all("SELECT 1 FROM settings WHERE key='mik-import-v1'")).length) {
        // Replace the former MIK-РЛ sample links with the three intervals from the supplied protocols.
        await this.run("DELETE FROM intervals WHERE equipment='mik'");
        await this.run("DELETE FROM catalog WHERE kind='site' AND equipment='mik'");
        const nodeIds = new Map();
        for (const section of mikImport.segments) {
          for (const rawName of [section.leftName, section.rightName]) {
            const name = String(rawName).trim();
            if (!name || nodeIds.has(name)) continue;
            const code = name.replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 25) || 'MIK';
            const id = await this.run("INSERT INTO catalog(kind,equipment,name,detail,code) VALUES('site','mik',?,?,?)", [name, name, code]);
            nodeIds.set(name, id);
          }
        }
        const model = require('./equipment-data.json').mik;
        for (const [index, section] of mikImport.segments.entries()) {
          const base = model.segments[index];
          const parameters = { ...base, readings:section.readings, cables:section.cables, comment:section.comment,
            sourceProtocol:section.source, sourceWorkbook:section.sourceWorkbook, sourceSheet:section.sourceSheet,
            sourceDate:section.sourceDate, sourceWorker:section.sourceWorker };
          await this.run('INSERT INTO intervals(equipment,left_id,right_id,template_idx,parameters) VALUES(?,?,?,?,?)',
            ['mik', nodeIds.get(section.leftName), nodeIds.get(section.rightName), section.templateIndex, JSON.stringify(parameters)]);
        }
        const today = new Date();
        const date = [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'), String(today.getDate()).padStart(2,'0')].join('-');
        const people = await this.all("SELECT id FROM catalog WHERE kind='person' ORDER BY id LIMIT 3");
        const personIds = people.map(person => person.id);
        const initialForm = { equipment:'mik', date, worker:personIds[1] || personIds[0] || 0, worker2:0,
          people:[personIds[0] || 0,personIds[1] || 0,personIds[2] || 0], segments:[],
          conclusion:'Проверка выполнена по параметрам исходных протоколов МИК-РЛ.' };
        await this.run("INSERT OR REPLACE INTO settings(key,value) VALUES('draft:mik',?)", [JSON.stringify(initialForm)]);
        await this.run("INSERT INTO settings(key,value) VALUES('mik-import-v1','1')");
      }
      await this.run('COMMIT');
    } catch (error) {
      await this.run('ROLLBACK');
      throw error;
    }
  }

  async seedIntervals() {
    const models = {tn: require('./protocol-data.json'), ...require('./equipment-data.json')};
    const pairs = {
      tn: [['УКПГ ГГП','г. Губкинский'],['УКПГ ГГП','УППГ ГГП'],['УППГ ГГП','ЗТГП']],
      micro: [['UPPG','GMP2B'],['GMP2A','GMP3B'],['GMP3A','GMP4B'],['GMP4A','GMP5B'],['GMP5A','GMP6B'],['GMP6A','KGP']],
      mik: [['КГП (Вост. купол)','КГП (Сев. купол)'],['КГП (Вост. купол)','КГП (Зап. купол)']]
    };
    for (const [type, links] of Object.entries(pairs)) {
      for (const [i, names] of links.entries()) {
        const ids = [];
        for (const [side, name] of names.entries()) {
          const key = side ? 'right' : 'left';
          const rows = await this.all("SELECT id FROM catalog WHERE kind='site' AND equipment=? AND (name=? OR id=?) ORDER BY name=? DESC,id LIMIT 1",
            [type, name, type === 'tn' ? models.tn.segments[i][key] : -1, name]);
          const detail = type === 'micro' ? ({UPPG:'Муравленковское УППГ', KGP:'КГП (вост. купол)'}[name] || name.replace(/^GMP(\d)[AB]$/, 'ГМП$1')) : name;
          const id = rows.length ? rows[0].id : await this.run("INSERT INTO catalog(kind,equipment,name,detail,code) VALUES('site',?,?,?,?)",[type,name,detail,name]);
          ids.push(id);
        }
        const {refLabels,referenceLabels,...parameters} = models[type].segments[i];
        await this.run('INSERT INTO intervals(equipment,left_id,right_id,template_idx,parameters) VALUES(?,?,?,?,?)',[type,...ids,i,JSON.stringify(parameters)]);
      }
    }
  }

  async intervals() {
    const rows = await this.all('SELECT * FROM intervals ORDER BY id');
    return rows.map(row => ({...JSON.parse(row.parameters), intervalId:row.id, equipment:row.equipment,
      left:row.left_id, right:row.right_id, templateIndex:row.template_idx}));
  }

  async addInterval({equipment,left,right,prototype}) {
    const intervals = await this.intervals();
    const base = intervals.find(s => s.intervalId === prototype && s.equipment === equipment);
    const sites = await this.all("SELECT id FROM catalog WHERE kind='site' AND equipment=? AND id IN (?,?)",[equipment,left,right]);
    if (!base || sites.length !== 2) throw new Error('Выберите два разных узла и образец параметров');
    if (intervals.some(s => s.equipment === equipment && [s.left,s.right].includes(left) && [s.left,s.right].includes(right))) throw new Error('Этот участок уже есть');
    await this.run('INSERT INTO intervals(equipment,left_id,right_id,template_idx,parameters) VALUES(?,?,?,?,?)',
      [equipment,left,right,base.templateIndex,JSON.stringify(base)]);
    return this.intervals();
  }

  async removeInterval(id) {
    await this.run('DELETE FROM intervals WHERE id=?', [id]);
    return this.intervals();
  }

  async saveIntervalParameters(segment) {
    await this.run('UPDATE intervals SET parameters=? WHERE id=? AND left_id=? AND right_id=?',
      [JSON.stringify(segment),segment.intervalId,segment.left,segment.right]);
    return this.intervals();
  }

  catalog() {
    return this.all('SELECT * FROM catalog ORDER BY name,id');
  }

  async saveRecord({ id, kind, name, detail, code, equipment = 'tn' }) {
    if (kind === 'site' && !['tn', 'micro', 'mik'].includes(equipment)) throw new Error('Выберите тип оборудования');
    if (!['person', 'site'].includes(kind)) throw new Error('Неизвестный справочник');
    if (id && kind === 'site' && (await this.all('SELECT 1 FROM intervals WHERE equipment<>? AND (left_id=? OR right_id=?)',[equipment,id,id])).length) throw new Error('Узел используется в участке другого типа');
    const fields = [name, detail, code].map(value => String(value ?? '').trim());
    if (!fields[0] || !fields[1] || (kind === 'site' && !fields[2])) throw new Error('Заполните все поля карточки');
    if (fields.some(value => value.length > 200)) throw new Error('Слишком длинное значение');
    try {
      if (id) await this.run('UPDATE catalog SET name=?,detail=?,code=?,equipment=? WHERE id=? AND kind=?', [...fields, equipment, id, kind]);
      else await this.run('INSERT INTO catalog(name,detail,code,kind,equipment) VALUES(?,?,?,?,?)', [...fields, kind, equipment]);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT') throw new Error('Такая карточка уже есть в справочнике');
      throw error;
    }
  }

  async removeRecord(id) {
    if ((await this.all('SELECT 1 FROM intervals WHERE left_id=? OR right_id=?',[id,id])).length) throw new Error('Узел используется в справочнике участков');
    return this.run('DELETE FROM catalog WHERE id=?', [id]);
  }

  history() {
    return this.all('SELECT id, created_at, date, data FROM inspections ORDER BY id DESC');
  }

  saveInspection(data) {
    return this.run('INSERT INTO inspections(date, data) VALUES (?, ?)', [data.date, JSON.stringify(data)]);
  }

  async inspection(id) {
    const [row] = await this.all('SELECT data FROM inspections WHERE id=?', [id]);
    if (!row) throw new Error('Запись не найдена');
    return JSON.parse(row.data);
  }

  async drafts() {
    const rows = await this.all("SELECT key,value FROM settings WHERE key IN ('draft','draft:tn','draft:micro','draft:mik')");
    const drafts = {};
    for (const row of rows) drafts[row.key === 'draft' ? 'tn' : row.key.slice(6)] = JSON.parse(row.value);
    return drafts;
  }

  saveDraft(data) {
    if (!['tn','micro','mik'].includes(data.equipment)) throw new Error('Неизвестный тип оборудования');
    return this.run("INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)", ['draft:' + data.equipment, JSON.stringify(data)]);
  }
}

module.exports = Database;

