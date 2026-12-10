const scopeWorkbook = require('./scope-workbook');
const fs = require('fs');
const path = require('path');
const OfficeArchive = require('./office-archive');
const { editCells } = require('./documents');
const models = require('./equipment-data.json');

const months = 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const load = name => new OfficeArchive(fs.readFileSync(path.join(__dirname, 'templates', name)));

function resolveForm(form, catalog) {
  const equipment = form.equipment;
  const model = models[equipment];
  if (!model) throw new Error('Неизвестный тип оборудования');
  const date = new Date(form.date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || !Number.isFinite(+date) ||
      date.toISOString().slice(0, 10) !== form.date || form.date < '1900-03-01') {
    throw new Error('Укажите корректную дату проверки');
  }
  function lookup(id, kind, label) {
    const item = catalog.find(entry => entry.id === Number(id) && entry.kind === kind);
    if (!item || (kind === 'site' && item.equipment !== equipment)) throw new Error('Выберите ' + label);
    return item;
  }
  const people = [0,1,2].map(i => lookup(form.people[i], 'person', 'участника комиссии'));
  if (new Set(people.map(person => person.id)).size !== 3) throw new Error('Выберите трёх разных участников комиссии');
  const workers = [lookup(form.worker, 'person', 'исполнителя работ')];
  if (form.worker2) workers.push(lookup(form.worker2, 'person', 'второго исполнителя'));
  if (workers.length === 2 && workers[0].id === workers[1].id) throw new Error('Выберите разных исполнителей');
  const conclusion = String(form.conclusion || '').trim();
  if (!conclusion) throw new Error('Заполните заключение комиссии');
  if (!form.segments?.length) throw new Error('Отметьте хотя бы один участок');
  const segments = form.segments.map((input, index) => {
    const templateIndex = input.templateIndex ?? index;
    const base = model.segments[templateIndex];
    if (!base) throw new Error('Шаблон участка не найден');
    const left = lookup(input.left, 'site', 'первый узел участка ' + (index + 1));
    const right = lookup(input.right, 'site', 'второй узел участка ' + (index + 1));
    if (left.id === right.id) throw new Error('Выберите разные узлы участка ' + (index + 1));
    const readings = {};
    for (const {row, label} of (base.rows || model.rows)) {
      readings[row] = base.readings[row].map((_, col) => {
        const value = String(input.readings?.[row]?.[col] ?? '').trim();
        if (!value) throw new Error('Заполните «' + label + '» на участке ' + (index + 1));
        if (equipment === 'micro' || row === 12) return value;
        const normalized = value.replace(',', '.');
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) throw new Error('Введите число в поле «' + label + '»');
        return Number(normalized);
      });
    }
    const cables = base.cables.map((_, i) => {
      const value = input.cables?.[i];
      if (equipment === 'micro' && ['ok','bad','na'].includes(value)) return value;
      if (equipment === 'mik' && typeof value === 'boolean') return value;
      throw new Error('Выберите состояние оборудования на участке ' + (index + 1));
    });
    const reference = {};
    for (const key of Object.keys(base.reference || {})) {
      const value = String(input.reference?.[key] ?? '').trim().replace(',', '.');
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) throw new Error('Проверьте справочные данные участка ' + (index + 1));
      reference[key] = Number(value);
    }
    return { templateIndex, left, right, readings, cables, reference, formulaRows:base.formulaRows || [], comment: String(input.comment || '').trim() };
  });
  return { equipment, date, people, worker: workers.map(person => person.name).join(', '), segments, conclusion };
}

function fill(template, fields) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in fields)) throw new Error('Отсутствует значение шаблона: ' + key);
    return escapeXml(fields[key]);
  });
}

function makeAct(data) {
  const archive = load(data.equipment + '-act.docx');
  const fields = {
    day: String(data.date.getUTCDate()).padStart(2, '0'),
    month: months[data.date.getUTCMonth()],
    year: data.date.getUTCFullYear(),
    sites: [...new Set(data.segments.flatMap(s => [s.left.detail, s.right.detail]))].join(', '),
    conclusion: data.conclusion
  };
  data.people.forEach((person, i) => {
    fields['role' + i] = person.detail;
    fields['name' + i] = person.name;
  });
  archive.update('word/document.xml', xml => fill(xml, fields));
  return archive.pack();
}

function makeMicroProtocol(data) {
  const archive = load('micro-protocol.docx');
  const fields = {
    date: data.date.toISOString().slice(0,10).split('-').reverse().join('.') + ' г.',
    worker: data.worker
  };
  data.segments.forEach((s, i) => {
    fields['s' + i + '_site0'] = s.left.name;
    fields['s' + i + '_site1'] = s.right.name;
    fields['s' + i + '_comment'] = s.comment;
    for (const [row, values] of Object.entries(s.readings)) values.forEach((value, col) => {
      fields['s' + i + '_r' + row + '_' + col] = value;
    });
    s.cables.forEach((value, j) => {
      const prefix = 's' + i + '_c' + Math.floor(j/2) + '_' + (j%2);
      fields[prefix + '_good'] = value === 'ok' ? 'Х' : value === 'na' ? '-' : '';
      fields[prefix + '_bad'] = value === 'bad' ? 'Х' : value === 'na' ? '-' : '';
    });
  });
  archive.update('word/document.xml', xml => {
    const tables = [...xml.matchAll(/<\/w:tbl>/g)];
    return fill(xml.slice(0, tables[2].index + '</w:tbl>'.length) + xml.slice(xml.lastIndexOf('<w:sectPr')), fields);
  });
  return archive.pack();
}

function wrapComment(value, maxLines, width) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  while (words.length && lines.length < maxLines) {
    let line = '';
    while (words.length && (line.length + words[0].length + 1 <= width || !line)) line += (line ? ' ' : '') + words.shift();
    lines.push(line);
  }
  while (words.length && lines.length) lines[lines.length-1] += ' ' + words.shift();
  return Array.from({length:maxLines}, (_, i) => lines[i] || '');
}

function makeMikProtocol(data) {
  const s = data.segments[0];
  const serial = +data.date / 86400000 + 25569;
  if (s.templateIndex === 0) {
    const archive = load('mik-ztgp-protocol.xlsx');
    const cells = {
      A5:'на участках связи ' + s.left.name + ' и ' + s.right.name,
      Y7:s.left.name, AM7:s.right.name, Y47:s.left.name, AM47:s.right.name,
      X40:serial, AF40:data.worker, X85:serial, AF85:data.worker,
      A68:'Дополнительные комментарии и наблюдения:'
    };
    for (const [row, values] of Object.entries(s.readings)) {
      if (s.formulaRows.includes(Number(row))) continue;
      const cols = row === '9' ? ['Y','AM'] : ['Y','AF','AM','AT'];
      values.forEach((value, j) => { cells[cols[j]+row] = value; });
    }
    wrapComment(s.comment, 5, 86).forEach((line, i) => { cells['A'+(69+i)] = line; });
    [48,50,52,54,56,58,60,62,64].forEach((row, check) => ['Z','AN'].forEach((col, side) => {
      const ok = s.cables[check*2+side];
      cells[col+row] = ok ? '√' : '';
      cells[col+(row+1)] = ok ? '' : '√';
    }));
    archive.update('xl/worksheets/sheet1.xml', xml => editCells(xml, cells));
    archive.update('xl/worksheets/sheet6.xml', xml => editCells(xml, {
      ...s.reference, B3:s.left.name + ' — ' + s.right.name
    }));
    archive.update('xl/workbook.xml', xml => xml.replace(/<calcPr\b[^>]*\/>/, '<calcPr calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/>'));
    return archive.pack();
  }

  const archive = load('mik-protocol.xlsx');
  const sheet = s.templateIndex;
  const sheetName = sheet === 1 ? 'КГП-Сев.КГП' : 'КГП-Зап.КГП ';
  const cells = {
    A5:'на участках связи ' + s.left.name + ' и ' + s.right.name,
    Y7:s.left.name, AM7:s.right.name, Y22:s.left.name, AM22:s.right.name,
    A34:'Дополнительные комментарии и наблюдения:',
    X41:serial, AF41:data.worker
  };
  wrapComment(s.comment, 3, 82).forEach((line, i) => { cells['A'+(35+i)] = line; });
  for (const [row, values] of Object.entries(s.readings)) {
    if (s.formulaRows.includes(Number(row))) continue;
    const cols = row === '9' ? ['Y','AM'] : ['Y','AF','AM','AT'];
    values.forEach((value, j) => { cells[cols[j]+row] = value; });
  }
  [23,25,27,29,31].forEach((row, check) => ['Z','AN'].forEach((col, side) => {
    const ok = s.cables[check*2+side];
    cells[col+row] = ok ? '√' : '';
    cells[col+(row+1)] = ok ? '' : '√';
  }));
  archive.update('xl/worksheets/sheet' + sheet + '.xml', xml => editCells(xml, cells));
  const reference = { ...s.reference };
  reference[sheet === 1 ? 'B3' : 'B28'] = s.left.name + ' — ' + s.right.name;
  archive.update('xl/worksheets/sheet3.xml', xml => editCells(xml, reference));
  const idx = sheet - 1;
  scopeWorkbook(archive, idx, ['КГП-Сев.КГП','КГП-Зап.КГП '], idx === 0 ? [3,25] : [28,50]);
  return archive.pack();
}

module.exports = {
  resolveForm,
  makeAct,
  makeProtocol: data => data.equipment === 'micro' ? makeMicroProtocol(data) : makeMikProtocol(data)
};
