const fs = require('fs');
const path = require('path');
const OfficeArchive = require('./office-archive');
const model = require('./protocol-data.json');

const xmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const escapeXml = value => String(value).replace(/[&<>"']/g, ch => xmlEntities[ch]);
const months = 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
const originalSheets = ['ГУС-УКПГ', 'УКПГ-УППГ', 'УППГ-ЗТГП)'];

function plain(value, label) {
  const text = String(value ?? '').trim();
  if (!text || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) throw new Error('Проверьте поле «' + label + '»');
  return text;
}

function number(value, label) {
  const normalized = String(value ?? '').trim().replace(',', '.');
  const result = Number(normalized);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) || !Number.isFinite(result)) {
    throw new Error('Введите число в поле «' + label + '»');
  }
  return result;
}

function resolveForm(form, catalog) {
  const lookup = (id, kind, label) => {
    const item = catalog.find(entry => entry.id === Number(id) && entry.kind === kind);
    if (!item) throw new Error('Выберите ' + label);
    return item;
  };
  const date = new Date(form.date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== form.date || form.date < '1900-03-01') {
    throw new Error('Укажите корректную дату проверки');
  }
  const people = [0, 1, 2].map(i => lookup(form.people[i], 'person', ['председателя', 'первого члена комиссии', 'второго члена комиссии'][i]));
  if (new Set(people.map(person => person.id)).size !== 3) throw new Error('Выберите трёх разных участников комиссии');
  const worker = lookup(form.worker, 'person', 'исполнителя работ');
  const segments = model.segments.map((base, index) => {
    const input = form.segments[index];
    const left = lookup(input.left, 'site', 'первый узел участка ' + (index + 1));
    const right = lookup(input.right, 'site', 'второй узел участка ' + (index + 1));
    if (left.id === right.id) throw new Error('На участке ' + (index + 1) + ' укажите два разных объекта');
    const readings = {};
    for (const { row, label } of model.rows) {
      readings[row] = base.readings[row].map((_, col) => {
        const value = input.readings[row]?.[col];
        const field = 'Участок ' + (index + 1) + ' · ' + label;
        if ([12, 19].includes(row)) return plain(value, field);
        const n = number(value, field);
        if (row >= 30 && (!Number.isInteger(n) || n < 0)) throw new Error(field + ' — требуется целое число от нуля');
        return n;
      });
    }
    const reference = {};
    for (const key of Object.keys(base.reference)) reference[key] = number(input.reference[key], 'Справочные данные ' + key);
    return { left, right, readings, reference, cables: input.cables, comment: input.comment || '' };
  });
  return { date, people, worker, segments, conclusion: plain(form.conclusion, 'Заключение комиссии') };
}

function loadTemplate(filename) {
  return new OfficeArchive(fs.readFileSync(path.join(__dirname, 'templates', filename)));
}

function makeAct({ date, people, segments, conclusion }) {
  const archive = loadTemplate('act.docx');
  const sites = [...new Set([segments[0].right, segments[0].left, ...segments.slice(1).flatMap(s => [s.left, s.right])].map(site => site.detail))];
  const split = Math.ceil(sites.length / 2);
  const fields = {
    day: String(date.getUTCDate()).padStart(2, '0'), month: months[date.getUTCMonth()], year: date.getUTCFullYear(),
    sites1: sites.slice(0, split).join(', ') + ',',
    sites2: sites.slice(split).join(', ') + '.', conclusion
  };
  if (sites.length === 1) { fields.sites1 = sites[0] + '.'; fields.sites2 = ''; }
  people.forEach((person, i) => { fields['role' + i] = person.detail; fields['name' + i] = person.name; });
  archive.update('word/document.xml', xml => xml.replace(/\{\{(\w+)\}\}/g, (_, key) => escapeXml(fields[key])));
  return archive.pack();
}

function sheetNames(segments) {
  const used = new Set(['справочная информация']);
  return segments.map(({ left, right }, i) => {
    const pair = i === 0 ? [right, left] : [left, right];
    const base = pair.map(site => site.code).join('-').replace(/[\\/:?*\[\]']/g, ' ').trim().slice(0, 31) || 'Участок';
    let name = base;
    for (let n = 2; used.has(name.toLocaleLowerCase('ru')); n++) {
      const suffix = ' (' + n + ')';
      name = base.slice(0, 31 - suffix.length) + suffix;
    }
    used.add(name.toLocaleLowerCase('ru'));
    return name;
  });
}

// Keep formatting and all untouched cells, including merged cells and drawings.
function editCells(xml, values, names) {
  const pending = new Set(Object.keys(values));
  const result = xml.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (original, attrs, body) => {
    const address = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
    if (pending.delete(address)) {
      const value = values[address];
      const tag = '<c' + attrs.replace(/\s+t="[^"]*"/, '');
      if (value === '') return tag + '/>';
      if (typeof value === 'number') return tag + '><v>' + value + '</v></c>';
      return tag + ' t="inlineStr"><is><t xml:space="preserve">' + escapeXml(value) + '</t></is></c>';
    }
    if (!body?.includes('<f>')) return original;
    return original.replace(/<f>(.*?)<\/f>/s, (_, formula) => {
      const rewritten = formula.replace(/&apos;([^&]+)&apos;!/g, (ref, old) => {
        const index = originalSheets.indexOf(old);
        return index < 0 ? ref : '&apos;' + escapeXml(names[index]) + '&apos;!';
      });
      return '<f>' + rewritten + '</f>';
    }).replace(/<v>[^<]*<\/v>/, '');
  });
  if (pending.size) throw new Error('В шаблоне отсутствуют ячейки ' + [...pending].join(', '));
  return result;
}

function makeProtocol({ date, worker, segments }) {
  const archive = loadTemplate('protocol.xlsx');
  const names = sheetNames(segments);
  const reference = {};
  segments.forEach((s, i) => {
    const compact = i === 2;
    const cols = compact ? ['C', 'J', 'Q', 'X'] : ['Y', 'AF', 'AM', 'AT'];
    const totals = compact ? ['K', 'U'] : ['AG', 'AQ'];
    const check = compact ? ['D', 'R'] : ['Z', 'AN'];
    const cells = { A5: 'на участках связи ' + s.left.name + ' и ' + s.right.name, A36: s.comment };
    [s.left, s.right].forEach((site, side) => {
      const col = cols[2 * side];
      cells[col + '7'] = cells[col + '23'] = cells[totals[side] + '29'] = site.name;
      [24, 26].forEach((row, cable) => {
        const ok = s.cables[2 * cable + side];
        cells[check[side] + row] = ok ? '√' : '';
        cells[check[side] + (row + 1)] = ok ? '' : '√';
      });
    });
    for (const { row } of model.rows) {
      const columns = row >= 30 ? totals : row === 9 ? [cols[0], cols[2]] : cols;
      columns.forEach((col, j) => { cells[col + row] = s.readings[row][j]; });
    }
    cells[compact ? 'B40' : 'X40'] = +date / 86400000 + 25569;
    cells[compact ? 'J40' : 'AF40'] = worker.name;
    archive.update('xl/worksheets/sheet' + (i + 1) + '.xml', xml => editCells(xml, cells, names));
    Object.assign(reference, s.reference);
    for (const [address, pattern] of Object.entries(model.segments[i].refLabels)) {
      reference[address] = pattern.replace(/\{(left|right)\}/g, (_, side) => s[side].name);
    }
  });
  archive.update('xl/worksheets/sheet4.xml', xml => editCells(xml, reference, names));
  archive.update('xl/workbook.xml', xml => xml.replace(/(<sheet name=")([^"]+)(")/g, (whole, start, old, end) => {
    const index = originalSheets.indexOf(old);
    return index < 0 ? whole : start + escapeXml(names[index]) + end;
  }).replace('<calcPr/>', '<calcPr calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/>'));
  return archive.pack();
}

module.exports = { resolveForm, makeAct, makeProtocol };

