'use strict';

const fs = require('fs');
const path = require('path');
const OfficeArchive = require('./office-archive');
const { makeAct: makeBaseAct } = require('./documents');

const XML_ESCAPE = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' };
const escapeXml = value => String(value).replace(/[&<>"']/g, ch => XML_ESCAPE[ch]);

function valueCell(xml, address, value) {
  let found = false;
  const out = xml.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (original, attrs, body = '') => {
    if (new RegExp('(?:^|\\s)r="' + address + '"').test(attrs)) {
      found = true;
      const clean = attrs.replace(/\s+t="[^"]*"/g, '');
      if (value === '' || value === null || value === undefined) return '<c' + clean + '/>';
      if (typeof value === 'number' && Number.isFinite(value)) return '<c' + clean + '><v>' + value + '</v></c>';
      return '<c' + clean + ' t="inlineStr"><is><t xml:space="preserve">' + escapeXml(value) + '</t></is></c>';
    }
    return original;
  });
  if (!found) throw new Error('В таблице не найдена ячейка ' + address);
  return out;
}

function excelSerial(iso) {
  const date = new Date(iso + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(+date)) throw new Error('Укажите корректную дату проверки');
  return Math.round(date.getTime() / 86400000 + 25569);
}

function cellValue(value) {
  if (typeof value !== 'string') return value;
  const text = value.trim().replace(',', '.');
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return Number(text);
  return value;
}

function workbookSheets(archive) {
  const workbook = archive.read('xl/workbook.xml');
  const rels = archive.read('xl/_rels/workbook.xml.rels');
  const targets = {};
  rels.replace(/<Relationship\b([^>]*)\/?\s*>/g, (_, attrs) => {
    const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
    const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
    if (id && target) targets[id] = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
    return _;
  });
  const sheets = [];
  workbook.replace(/<sheet\b([^>]*)\/?\s*>/g, (_, attrs) => {
    const name = /\bname="([^"]+)"/.exec(attrs)?.[1];
    const rid = /\br:id="([^"]+)"/.exec(attrs)?.[1];
    const state = /\bstate="([^"]+)"/.exec(attrs)?.[1] || '';
    if (name && rid && targets[rid]) sheets.push({ name, path: targets[rid], state });
    return _;
  });
  return { workbook, sheets };
}

function makeSourceWorkbook(templatePath, segments, allDefinitions) {
  const archive = new OfficeArchive(fs.readFileSync(templatePath));
  const { workbook, sheets } = workbookSheets(archive);
  const byName = new Map(sheets.map(sheet => [sheet.name, sheet]));
  const selected = new Set(segments.map(segment => segment.sheet));
  const sourceNames = new Set(allDefinitions.filter(item => item.source === segments[0].source).map(item => item.sheet));
  for (const segment of segments) {
    const sheet = byName.get(segment.sheet);
    if (!sheet) throw new Error('В исходном файле не найден лист «' + segment.sheet + '»');
    let xml = archive.read(sheet.path);
    for (const [address, value] of Object.entries(segment.values || {})) {
      if (value === undefined) continue;
      xml = valueCell(xml, address, cellValue(value));
    }
    if (segment.headerCells) {
      xml = valueCell(xml, segment.headerCells[0], segment.left || '');
      xml = valueCell(xml, segment.headerCells[1], segment.right || '');
    }
    xml = valueCell(xml, segment.dateCell, excelSerial(segment.formDate || segments.formDate));
    if (segment.nameCell) xml = valueCell(xml, segment.nameCell, segment.workerName || '');
    if (segment.commentCell && segment.comment !== undefined) {
      for (const address of segment.commentCells || [segment.commentCell]) {
        if (new RegExp('r="' + address + '"').test(xml)) xml = valueCell(xml, address, '');
      }
      xml = valueCell(xml, segment.commentCell, segment.comment ? segment.commentLabel + ' ' + segment.comment : segment.commentLabel);
    }
    archive.replace(sheet.path, xml);
  }
  const updated = workbook.replace(/<sheet\b([^>]*?)(\/?>)/g, (whole, attrs, ending) => {
    const name = /\bname="([^"]+)"/.exec(attrs)?.[1];
    if (!sourceNames.has(name)) return whole;
    const state = selected.has(name) ? '' : ' state="hidden"';
    const clean = attrs.replace(/\s+state="[^"]*"/g, '');
    return '<sheet' + clean + state + ending;
  }).replace(/<calcPr\b([^>]*?)\s*\/>/, (_, attrs) => {
    const clean = attrs.replace(/\s+(?:fullCalcOnLoad|forceFullCalc|calcMode)="[^"]*"/g, '');
    return '<calcPr' + clean + ' fullCalcOnLoad="1" forceFullCalc="1" calcMode="auto"/>';
  }).replace(/(<workbookView\b[^>]*\bactiveTab=")\d+(")/, '$1' + Math.max(0, sheets.findIndex(sheet => selected.has(sheet.name))) + '$2');
  archive.replace('xl/workbook.xml', updated);
  return archive.pack();
}

function resolveImportedForm(form, catalog) {
  const date = new Date(String(form.date || '') + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date || '') || !Number.isFinite(+date) || date.toISOString().slice(0,10) !== form.date) throw new Error('Укажите корректную дату проверки');
  const lookup = (id, kind, label, required=true) => {
    if (!required && !id) return null;
    const item = catalog.find(entry => entry.id === Number(id) && entry.kind === kind);
    if (!item) throw new Error('Выберите ' + label);
    return item;
  };
  const people = [0,1,2].map(i => lookup(form.people?.[i], 'person', ['председателя','члена комиссии 1','члена комиссии 2'][i]));
  if (new Set(people.map(person => person.id)).size !== people.length) throw new Error('Выберите трёх разных участников комиссии');
  const worker = lookup(form.worker, 'person', 'исполнителя работ');
  const worker2 = lookup(form.worker2, 'person', 'второго исполнителя', false);
  const segments = form.segments.filter(section => section.selected !== false).map(section => ({
    ...section,
    left: lookup(section.left, 'site', 'первый узел участка').name,
    right: lookup(section.right, 'site', 'второй узел участка').name
  }));
  if (!segments.length) throw new Error('Отметьте хотя бы один участок связи');
  return { date, people, worker, worker2, segments, conclusion: String(form.conclusion || '').trim() };
}

function makeImportedAct(values) {
  const segments = values.segments.map(section => ({
    left: { name:section.left, detail:section.left }, right: { name:section.right, detail:section.right }
  }));
  const bytes = makeBaseAct({ date:values.date, people:values.people, segments, conclusion:values.conclusion || 'Проверка выполнена. Данные измерений приведены в протоколах.' });
  const hasE = values.segments.some(section => /Mini-Link E/.test(section.equipmentHeading));
  if (!hasE) return bytes;
  const archive = new OfficeArchive(bytes);
  archive.update('word/document.xml', xml => xml.replace(/<w:t>TN<\/w:t>/g, '<w:t>E”, “Mini - Link TN</w:t>'));
  return archive.pack();
}

function makeProtocolFiles(form, definitions, templateRoot) {
  const selected = form.segments.filter(segment => segment.selected !== false);
  if (!selected.length) throw new Error('Отметьте хотя бы один участок связи');
  const result = [];
  const groups = new Map();
  for (const segment of selected) {
    if (!groups.has(segment.source)) groups.set(segment.source, []);
    groups.get(segment.source).push({ ...segment, formDate: form.date, workerName: form.workerName || '' });
  }
  for (const [source, segments] of groups) {
    const template = segments[0].template;
    const bytes = makeSourceWorkbook(path.join(templateRoot, template), segments, definitions);
    result.push({ source, bytes, sections: segments.map(x => x.sheet) });
  }
  return result;
}

module.exports = { makeProtocolFiles, resolveImportedForm, makeImportedAct, excelSerial };
