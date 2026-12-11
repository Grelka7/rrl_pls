'use strict';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pencilIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/></svg>';
const trashIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
const personLabels = ['Председатель', 'Член комиссии 1', 'Член комиссии 2'];
const referenceLabels = {
  E3:'Длина пролёта, км', E4:'Диаметр первой антенны, м', G4:'Диаметр второй антенны, м',
  E5:'Коэффициент использования первой антенны', G5:'Коэффициент использования второй антенны',
  E6:'Потери первого делителя, дБ', G6:'Потери второго делителя, дБ', G7:'Потери волновода, дБ',
  E27:'Длина пролёта, км', E28:'Диаметр антенны, м', E29:'Коэффициент использования антенны',
  E53:'Длина пролёта, км', E54:'Диаметр антенны первого узла, м', E55:'Диаметр антенны второго узла, ствол 1, м',
  G55:'Диаметр антенны второго узла, ствол 2, м', E56:'Коэффициент использования антенны 1',
  G56:'Коэффициент использования антенны 2', E57:'Потери волновода, дБ', E64:'Расчётная частота передачи, МГц',
  E65:'Расчётная частота приёма, МГц'
};
const equipmentNames = {tn:'Mini Link TN', micro:'Micro Link GS', mik:'МИК-РЛ'};
let catalog, model, form, history = [], models, forms = {}, equipment = 'tn';
let nav = 'form', tab = 'general', segmentIndex = 0, dirty = false, busy = false;
let editing, removing, removingInterval = false, noticeTimer, intervals = [], autosaveTimer, autosaveVersion = 0;
const unchecked = new WeakMap();
const formCatalog = () => {
  const saved = form?.catalogSnapshot || [];
  const ids = new Set(saved.map(item => item.id));
  return saved.concat(catalog.filter(item => !ids.has(item.id)));
};
const find = id => formCatalog().find(item => item.id === Number(id));
const siteName = id => find(id)?.name || 'Выберите объект';
const route = s => siteName(s.left) + ' — ' + siteName(s.right);

function notify(message, error = false) {
  const box = $('#notice');
  clearTimeout(noticeTimer);
  box.textContent = message;
  box.className = error ? 'errorbox' : '';
  box.hidden = false;
  noticeTimer = setTimeout(() => { box.hidden = true; }, error ? 10000 : 7000);
}
function report(error) {
  return String(error.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
function markDirty() {
  dirty = true;
  $('#draft-state').textContent = 'Сохранение текущих параметров…';
  clearTimeout(autosaveTimer);
  const version = ++autosaveVersion;
  const activeForm = form;
  const snapshot = structuredClone(form);
  snapshot.saved = true;
  autosaveTimer = setTimeout(() => {
    window.ppr.saveDraft(snapshot).then(() => {
      if (version !== autosaveVersion || activeForm !== form) return;
      form.saved = true;
      dirty = false;
      $('#draft-state').textContent = 'Текущие параметры сохранены';
    }).catch(error => notify('Не удалось автоматически сохранить параметры: ' + report(error), true));
  }, 350);
}

function selectBox(label, kind, value, binding) {
  const options = formCatalog().filter(x => x.kind === kind && (kind !== 'site' || (x.equipment || 'tn') === equipment)).map(x =>
    `<option value="${x.id}" ${Number(value) === x.id ? 'selected' : ''}>${esc(x.name)}</option>`
  ).join('');
  return `<label class="field">${esc(label)}<select ${binding}><option value="">Выберите из списка</option>${options}</select></label>`;
}
const tabs = () => `<div class="tabs" aria-label="Раздел проверки">
  <button data-tab="general" class="${tab === 'general' ? 'current' : ''}">Общие сведения</button>
  <button data-tab="protocol" class="${tab === 'protocol' ? 'current' : ''}">Участки и измерения</button></div>`;

function generalView() {
  return `<div class="overview"><div class="stack">
    <section class="card"><h2>Проверка</h2><div class="fields">
    <label class="field">Дата проверки<input type="date" min="1900-03-01" max="9999-12-31" data-key="date" value="${esc(form.date)}"></label>
    ${selectBox('Работы провёл', 'person', form.worker, 'data-key="worker"')}
    ${selectBox('Второй исполнитель', 'person', form.worker2, 'data-key="worker2"')}</div></section>
    <section class="card"><h2>Состав комиссии</h2><div class="commission">${personLabels.map((label, i) =>
      `<div>${selectBox(label, 'person', form.people[i], `data-person="${i}"`)}<small>${esc(find(form.people[i])?.detail || 'Должность из справочника')}</small></div>`
    ).join('')}</div></section>
    <section class="card conclusion-card"><h2>Заключение комиссии</h2><label class="field"><span class="sr-only">Текст заключения для акта</span><textarea rows="3" maxlength="1600" data-key="conclusion">${esc(form.conclusion)}</textarea></label></section>
    </div></div>`;
}

function readingsTable(s, counters) {
  const rows = model.rows.filter(field => (field.row >= 30) === counters);
  const title = counters ? 'Ошибки за 24 часа' : 'Параметры радиомодулей';
  return `<section class="card"><h2>${title}</h2><div class="scroll-table"><table class="measure"><thead>
    <tr><th rowspan="${counters ? 1 : 2}">Параметр</th>${[s.left, s.right].map(id => `<th colspan="${counters ? 1 : 2}">${esc(siteName(id))}</th>`).join('')}</tr>
    ${counters ? '' : '<tr><th>Модуль 1</th><th>Модуль 2</th><th>Модуль 1</th><th>Модуль 2</th></tr>'}</thead><tbody>
    ${rows.map(({row,label,unit}) => `<tr><th scope="row">${esc(label)}${unit && unit !== '─' ? `<small>${esc(unit)}</small>` : ''}</th>${s.readings[row].map((value, i) =>
      `<td colspan="${row === 9 ? 2 : 1}"><input aria-label="${esc(label)} · ${i + 1}" data-row="${row}" data-col="${i}" inputmode="${counters ? 'numeric' : [12,19].includes(row) ? 'text' : 'decimal'}" value="${esc(value)}"></td>`).join('')}</tr>`).join('')}
    </tbody></table></div></section>`;
}

function intervalKey(s) {
  return String(s.intervalId || `legacy-${s.left}-${s.right}-${s.templateIndex}`);
}

function restoreIntervals(saved) {
  saved.equipment ||= 'tn';
  saved.segments = saved.segments.map((s, i) => {
    const known = intervals.find(link => link.equipment === saved.equipment && link.left === s.left && link.right === s.right);
    return {...s, intervalId:s.intervalId ?? known?.intervalId, templateIndex:s.templateIndex ?? i};
  }).filter(s => s.left && s.right);
  return saved;
}

function intervalPicker() {
  const available = intervals.filter(s => s.equipment === equipment);
  const known = new Set(available.map(intervalKey));
  const legacy = new Map();
  for (const s of [...(unchecked.get(form)?.values() || []), ...form.segments]) {
    if (!known.has(intervalKey(s))) legacy.set(intervalKey(s),s);
  }
  const links = [...available, ...legacy.values()];
  return `<section class="card"><div class="card-head"><h2>Участки проверки</h2><button class="secondary" data-new-interval>＋ Добавить участок</button></div>
    <div class="link-list">${links.map(s => {
      const key = intervalKey(s), index = form.segments.findIndex(item => intervalKey(item) === key);
      return `<div class="link-row"><label><input type="checkbox" data-link="${esc(key)}" ${index >= 0 ? 'checked' : ''}>${esc(route(s))}</label>
      <div class="row-actions">${index < 0 ? '' : `<button class="secondary" data-route="${index}" aria-pressed="${index === segmentIndex}">Измерения</button>`}
      ${s.intervalId && known.has(key) ? `<button class="icon-action delete-action" data-remove-interval="${s.intervalId}" title="Удалить участок" aria-label="Удалить участок ${esc(route(s))}">${trashIcon}</button>` : ''}</div></div>`;
    }).join('')}</div></section>`;
}

function toggleInterval(key, checked) {
  const cache = unchecked.get(form) || new Map();
  unchecked.set(form, cache);
  if (checked) {
    const source = cache.get(key) || intervals.find(s => intervalKey(s) === key);
    if (!source) return;
    form.segments.push(structuredClone(source));
    segmentIndex = form.segments.length - 1;
  } else {
    const index = form.segments.findIndex(s => intervalKey(s) === key);
    if (index < 0) return;
    cache.set(key, form.segments.splice(index,1)[0]);
    if (index <= segmentIndex) segmentIndex = Math.max(0, segmentIndex - 1);
  }
  markDirty();
  render();
}

function protocolView() {
  const picker = intervalPicker();
  if (!form.segments.length) return picker;
  const s = form.segments[segmentIndex];
  const sourceInfo = s.source ? `<p class="hint">${esc(s.equipmentHeading)} · исходный лист «${esc(s.sheet)}»</p>` : s.sourceProtocol ? `<p class="hint">Исходный протокол Micro Link G-S от ${esc(s.sourceDate)} · ${esc(s.sourceWorker)}</p>` : '';
  const heading = `<section class="card card-head"><div><h2>${esc(route(s))}</h2>${sourceInfo}</div>${s.intervalId ? '<button class="secondary" data-defaults>Запомнить параметры участка</button>' : ''}</section>`;
  return `<div class="stack">${picker}${heading}${s.source ? importedMeasurements(s) : equipment === 'tn' ? tnMeasurements(s) : extraProtocolView()}</div>`;
}

function importedMeasurements(s) {
  const numeric = value => typeof value === 'number' || (typeof value === 'string' && /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value.trim()));
  const cellInput = (address, value, label) => `<td><input aria-label="${esc(label)}" data-import-cell="${esc(address)}" inputmode="${numeric(value) ? 'decimal' : 'text'}" value="${esc(value ?? '')}"></td>`;
  const params = s.paramRows.map(row => `<tr><th scope="row">${esc(row.label)}${row.unit && row.unit !== '─' ? `<small>${esc(row.unit)}</small>` : ''}</th>${row.addresses.map((address, i) => {
    const original = row.values[i];
    return typeof original === 'string' && original.startsWith('=')
      ? '<td><input aria-label="Результат расчёта Excel" value="Расчёт в Excel" readonly></td>'
      : cellInput(address, s.values?.[address] ?? original, row.label + ' · модуль ' + (i % 2 + 1));
  }).join('')}</tr>`).join('');
  const counters = s.counterRows.map(row => `<tr><th scope="row">${esc(row.label)}</th>${row.values.map((item, i) => cellInput(item.address, s.values?.[item.address] ?? item.value, row.label + ' · узел ' + (i + 1))).join('')}</tr>`).join('');
  const checks = s.checkRows.map(row => `<tr><th scope="row">${esc(row.label)}</th>${row.marks.map((item, i) => `<td><label class="field compact-field">${esc(i % 2 ? siteName(s.right) : siteName(s.left))}<select aria-label="${esc(row.label)} · ${esc(i % 2 ? siteName(s.right) : siteName(s.left))}" data-import-cell="${esc(item.address)}">${['√','─',''].map(value => `<option value="${esc(value)}" ${(s.values?.[item.address] ?? item.value) === value ? 'selected' : ''}>${value === '√' ? 'Проверено' : value === '─' ? 'Не применяется' : 'Без отметки'}</option>`).join('')}</select></label></td>`).join('')}</tr>`).join('');
  return `<div class="stack">
    <section class="card"><h2>Параметры аппаратуры</h2><div class="scroll-table"><table class="measure"><thead><tr><th>Параметр</th>${s.paramRows[0]?.addresses.map((_,i) => `<th>${esc(i < 2 ? siteName(s.left) : siteName(s.right))} · модуль ${i % 2 + 1}</th>`).join('')}</tr></thead><tbody>${params}</tbody></table></div></section>
    ${checks ? `<section class="card"><h2>Контроль аппаратуры</h2><div class="scroll-table"><table class="measure"><thead><tr><th>Проверка</th><th>${esc(siteName(s.left))}</th><th>${esc(siteName(s.right))}</th></tr></thead><tbody>${checks}</tbody></table></div></section>` : ''}
    ${counters ? `<section class="card"><h2>Параметры цифрового сигнала</h2><div class="scroll-table"><table class="measure"><thead><tr><th>Параметр</th>${s.counterRows[0].values.map((_,i)=>`<th>${esc(i ? siteName(s.right) : siteName(s.left))}</th>`).join('')}</tr></thead><tbody>${counters}</tbody></table></div></section>` : ''}
    <section class="card"><h2>Комментарии и наблюдения</h2><textarea rows="3" maxlength="1200" aria-label="Комментарии по участку" data-import-comment>${esc(s.comment || '')}</textarea></section>
    </div>`;
}

function tnMeasurements(s) {
  return `<div class="stack">${readingsTable(s,false)}${readingsTable(s,true)}
    <section class="card"><h2>Состояние кабелей</h2><div class="fields">${['Балансный кабель трафика','Радиокабель'].flatMap((label,k) => [s.left,s.right].map((site,j) => {
      const n=k*2+j;
      return `<label class="field">${esc(label)} · ${esc(siteName(site))}<select data-cable="${n}"><option value="1" ${s.cables[n] ? 'selected' : ''}>Исправен</option><option value="0" ${s.cables[n] ? '' : 'selected'}>Неисправен</option></select></label>`;
    })).join('')}</div></section>
    <details class="card"><summary>Справочные данные для расчётов</summary><p class="hint">Excel пересчитает уровень приёма и усиление антенны при открытии протокола.</p><div class="fields">${Object.entries(s.reference).map(([key,v]) =>
      `<label class="field">${esc(referenceLabels[key] || key)}<input data-ref="${key}" inputmode="decimal" value="${esc(v)}"></label>`).join('')}</div></details>
    <section class="card"><h2>Комментарии и наблюдения</h2><textarea rows="2" maxlength="800" aria-label="Комментарии по участку" data-comment>${esc(s.comment)}</textarea></section></div>`;
}


function extraProtocolView() {
  const s = form.segments[segmentIndex];
  const segmentModel = model.segments[s.templateIndex] || model;
  const checks = equipment === 'micro'
    ? ['Сигнал аварии ближней станции','Сигнал аварии дальней станции','Кабели трафика','Кабели снижения','Переключение через Subnetwork Craft Terminal','Проверка резервирования']
    : (segmentModel.checks || ['Аварийная сигнализация станций','Преобразователь питания','Кабели снижения','Служебный канал','Ошибки BER за 24 часа']);
  return `<div class="stack"><section class="card"><h2>Измерения</h2>${equipment === 'mik' && segmentModel.formulaRows?.length ? '<p class="hint">Расчётные значения пересчитываются в Excel при открытии протокола.</p>' : ''}<div class="scroll-table"><table class="measure"><thead>
    <tr><th rowspan="2">Параметр</th><th colspan="2">${esc(siteName(s.left))}</th><th colspan="2">${esc(siteName(s.right))}</th></tr>
    <tr><th>Модуль 1</th><th>Модуль 2</th><th>Модуль 1</th><th>Модуль 2</th></tr></thead><tbody>
    ${(equipment === 'mik' ? segmentModel.rows : model.rows).map(({row,label,unit}) => `<tr><th scope="row">${esc(label)}${unit ? `<small>${esc(unit)}</small>` : ''}</th>${s.readings[row].map((value, i) =>
      `<td colspan="${s.readings[row].length === 2 ? 2 : 1}"><input aria-label="${esc(label)} · ${i+1}" data-row="${row}" data-col="${i}" inputmode="${(equipment === 'micro' ? [5,10].includes(row) : row === 12) ? 'text' : 'decimal'}" ${segmentModel.formulaRows?.includes(row) ? 'readonly' : ''} value="${esc(value)}"></td>`).join('')}</tr>`).join('')}
    </tbody></table></div></section>
    <section class="card"><h2>Проверка оборудования</h2><div class="fields">${checks.flatMap((label,k) => [s.left,s.right].map((site,j) => {
      const n=k*2+j, v=s.cables[n];
      const options = equipment === 'micro' ? [['ok','Исправен'],['bad','Неисправен'],['na','Не проверялось']] : [['1','Исправен'],['0','Неисправен']];
      const selected = equipment === 'micro' ? v : v ? '1' : '0';
      return `<label class="field">${esc(label)} · ${esc(siteName(site))}<select data-extra-cable="${n}">${options.map(([value,text]) =>
        `<option value="${value}" ${selected === value ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;
    })).join('')}</div></section>
    ${equipment === 'mik' ? `<details class="card"><summary>Справочные данные для расчётов</summary><div class="fields">${Object.entries(s.reference).map(([key,v]) =>
      `<label class="field">${esc(segmentModel.referenceLabels[key] || referenceLabels[key] || key)}<input data-ref="${key}" inputmode="decimal" value="${esc(v)}"></label>`).join('')}</div></details>` : ''}
    <section class="card"><h2>Комментарии и наблюдения</h2><textarea rows="3" maxlength="800" aria-label="Комментарии по участку" data-comment>${esc(s.comment)}</textarea></section></div>`;
}

function catalogView() {
  const kind = nav === 'sites' ? 'site' : 'person';
  const records = catalog.filter(x => x.kind === kind && (kind !== 'site' || (x.equipment || 'tn') === equipment));
  const desc = kind === 'site' ? 'Название для акта' : 'Должность';
  return `<section class="card directory"><table><thead><tr><th>${kind === 'site' ? 'Объект в протоколе' : 'Фамилия и инициалы'}</th><th>${desc}</th>${kind === 'site' ? '<th>Сокращение</th>' : ''}<th></th></tr></thead><tbody>
    ${records.map(x => `<tr><th scope="row">${esc(x.name)}</th><td>${esc(x.detail)}</td>${kind === 'site' ? `<td>${esc(x.code)}</td>` : ''}<td class="row-actions"><button class="icon-action edit-action" data-edit="${x.id}" title="Изменить" aria-label="Изменить ${esc(x.name)}">${pencilIcon}</button><button class="icon-action delete-action" data-remove="${x.id}" aria-label="Удалить ${esc(x.name)}" title="Удалить">${trashIcon}</button></td></tr>`).join('')}
    </tbody></table>${records.length ? '' : '<p class="hint">Справочник пуст. Добавьте первую запись.</p>'}</section>`;
}

function historyView() {
  if (!history.length) return '<section class="card"><p class="hint">Сохранённых проверок пока нет.</p></section>';
  return `<section class="card directory"><table><thead><tr><th>Оборудование</th><th>Дата проверки</th><th>Сохранено</th><th></th></tr></thead><tbody>${history.map(item =>
    `<tr><td>${esc(equipmentNames[JSON.parse(item.data).equipment || 'tn'])}</td><td>${esc(item.date)}</td><td>${esc(item.created_at)}</td><td class="row-actions"><button data-history="${item.id}">Открыть</button></td></tr>`).join('')}</tbody></table></section>`;
}

function render() {
  const atForm = nav === 'form';
  document.querySelectorAll('[data-equipment]').forEach(b => b.classList.toggle('selected', b.dataset.equipment === equipment));
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === nav));
  $('#section-label').textContent = atForm ? equipmentNames[equipment].toLocaleUpperCase('ru') + ' · ПЛАНОВО-ПРОФИЛАКТИЧЕСКИЕ РАБОТЫ' : nav === 'history' ? 'АРХИВ ПРОВЕРОК' : 'СПРАВОЧНИК';
  $('#page-title').textContent = atForm ? 'Оформление проверки' : nav === 'sites' ? 'Объекты связи' : nav === 'people' ? 'Сотрудники' : 'История';
  $('#head-action').innerHTML = atForm || nav === 'history' ? '' : `<button class="primary" data-add>＋ ${nav === 'sites' ? 'Добавить объект' : 'Добавить сотрудника'}</button>`;
  $('#workspace').innerHTML = atForm ? tabs() + (tab === 'general' ? generalView() : protocolView()) : nav === 'history' ? historyView() : catalogView();
  $('#actions').hidden = !atForm;
  $('#draft-state').textContent = dirty ? 'Сохранение текущих параметров…' : form.saved ? 'Текущие параметры сохранены' : 'Автосохранение включено';
}

function field(label,key,value,max=160) {
  return `<label class="field">${label}<input required maxlength="${max}" name="${key}" value="${esc(value)}"></label>`;
}
function showEditor(id) {
  const site = nav === 'sites';
  editing = id ? catalog.find(item => item.id === id) : {kind: site ? 'site' : 'person', equipment};
  const typeOptions = Object.entries(equipmentNames).map(([key,label]) =>
    `<option value="${key}" ${(editing.equipment || equipment) === key ? 'selected' : ''}>${label}</option>`).join('');
  $('#record-title').textContent = site ? 'Карточка объекта' : 'Карточка сотрудника';
  $('#record-fields').innerHTML = field(site ? 'Название в протоколе' : 'Фамилия и инициалы','name',editing.name) +
    field(site ? 'Название в акте' : 'Должность','detail',editing.detail) +
    (site ? field('Сокращение для вкладки Excel','code',editing.code,25) +
    `<label class="field">Тип оборудования<select name="equipment">${typeOptions}</select></label>` : '');
  $('#record-error').textContent = '';
  $('#record-dialog').showModal();
}
$('#record-form').addEventListener('submit',async e => {
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  try {
    if (editing.kind === 'interval') {
      const values = new FormData(e.target);
      intervals = await window.ppr.addInterval({equipment, left:Number(values.get('left')), right:Number(values.get('right')), prototype:Number(values.get('prototype'))});
    } else catalog = await window.ppr.saveRecord({...editing,code:'',...Object.fromEntries(new FormData(e.target))});
    $('#record-dialog').close();
    render();
  } catch (error) { $('#record-error').textContent = report(error); }
  finally { button.disabled = false; }
});
$('#confirm-delete').onclick = async () => {
  $('#confirm-delete').disabled = true;
  try {
    if (removingInterval) {
      intervals = await window.ppr.removeInterval(removing);
      const index = form.segments.findIndex(s => s.intervalId === removing);
      if (index >= 0) {
        form.segments.splice(index, 1);
        segmentIndex = Math.max(0, Math.min(segmentIndex, form.segments.length - 1));
        markDirty();
      }
      unchecked.get(form)?.delete(String(removing));
    } else {
      catalog = await window.ppr.removeRecord(removing);
    }
    $('#delete-dialog').close();
    render();
  } catch (error) { notify(report(error),true); }
  finally { $('#confirm-delete').disabled = false; }
};
$('#cancel-delete').onclick = () => $('#delete-dialog').close();
document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button || !form) return;
  const d=button.dataset;
  if ('removeInterval' in d) {
    removingInterval = true;
    removing = Number(d.removeInterval);
    const link = intervals.find(item => item.intervalId === removing);
    $('#delete-name').textContent = route(link) + '. Участок будет удалён из справочника.';
    $('#delete-dialog').showModal();
    return;
  }
  if ('newInterval' in d) {
    editing = {kind:'interval'};
    const sites = catalog.filter(x => x.kind === 'site' && x.equipment === equipment);
    const options = sites.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
    const templates = intervals.filter(x => x.equipment === equipment).map(x => `<option value="${x.intervalId}">${esc(route(x))}</option>`).join('');
    $('#record-title').textContent = 'Новый участок · ' + equipmentNames[equipment];
    $('#record-fields').innerHTML = ['Начальный узел','Конечный узел'].map((label,i) => `<label class="field">${label}<select required name="${i ? 'right' : 'left'}"><option value="">Выберите объект</option>${options}</select></label>`).join('') +
      `<label class="field">Скопировать начальные параметры и форму протокола с участка<select required name="prototype">${templates}</select></label>`;
    $('#record-error').textContent = '';
    $('#record-dialog').showModal();
    return;
  }
  if ('defaults' in d) {
    window.ppr.saveInterval(structuredClone(form.segments[segmentIndex])).then(links => {
      intervals = links; notify('Параметры записаны для следующих проверок этого участка');
    }).catch(error => notify(report(error),true));
    return;
  }
  if ('close' in d) { $('#record-dialog').close(); return; }
  if ('add' in d || 'edit' in d) { showEditor(Number(d.edit)); return; }
  if ('remove' in d) {
    removingInterval = false;
    removing=Number(d.remove);
    $('#delete-name').textContent = find(removing).name + '. Если запись выбрана в карточке, потребуется выбрать замену.';
    $('#delete-dialog').showModal();
    return;
  }
  if (d.equipment) {
    forms[equipment] = form;
    equipment = d.equipment;
    model = models[equipment];
    form = forms[equipment] || (forms[equipment] = newForm(equipment));
    segmentIndex=0;
    tab='general';
    render();
    return;
  }
  if ('history' in d) {
    window.ppr.historyGet(Number(d.history)).then(saved => {
      equipment = saved.equipment || 'tn';
      model = models[equipment];
      form = forms[equipment] = restoreIntervals(saved);
      segmentIndex=0; nav='form'; tab='general'; dirty=true; render();
    }).catch(error => notify(report(error),true));
    return;
  }
  if (d.nav) nav=d.nav;
  else if (d.tab) tab=d.tab;
  else if ('route' in d) { tab='protocol'; segmentIndex=Number(d.route); }
  else return;
  render();
  window.scrollTo(0,0);
});
// Adjust only the focused field under the pointer. The regular input handler
// also updates the draft, history and document export for wheel edits.
$('#workspace').addEventListener('wheel', event => {
  const field = event.target;
  if (field !== document.activeElement || !(field instanceof HTMLInputElement) ||
      !['decimal', 'numeric'].includes(field.inputMode) || !event.deltaY ||
      event.ctrlKey || event.shiftKey) return;

  const raw = field.value.trim().replace(/^([+-])\s+/, '$1');
  if (raw && !/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(raw)) return;
  const integer = field.inputMode === 'numeric';
  const current = Number(raw.replace(',', '.'));
  if (!Number.isFinite(current) || (integer && !Number.isInteger(current))) return;
  event.preventDefault();

  const direction = Math.sign(event.deltaY);
  const precision = Math.max(1, (raw.split(/[.,]/)[1] || '').length);
  const next = integer ? String(Math.max(0, current + direction))
    : (current + direction / 10).toFixed(Math.min(precision, 100));
  field.value = raw.includes(',') ? next.replace('.', ',') : next;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}, { passive: false });

$('#workspace').addEventListener('input',e => {
  const el=e.target, d=el.dataset, s=form.segments[segmentIndex];
  if (d.link) { toggleInterval(d.link, el.checked); return; }
  if (d.key) form[d.key]=['worker','worker2'].includes(d.key) ? Number(el.value) : el.value;
  else if ('person' in d) form.people[Number(d.person)]=Number(el.value);
  else if (d.end) s[d.end]=Number(el.value);
  else if ('row' in d) s.readings[d.row][Number(d.col)]=el.value;
  else if (d.importCell) s.values[d.importCell]=el.value;
  else if ('importComment' in d) s.comment=el.value;
  else if (d.ref) s.reference[d.ref]=el.value;
  else if ('comment' in d) s.comment=el.value;
  else if ('cable' in d) s.cables[Number(d.cable)]=el.value === '1';
  else if ('extraCable' in d) s.cables[Number(d.extraCable)]=equipment === 'micro' ? el.value : el.value === '1';
  else return;
  markDirty();
  if ('person' in d) el.closest('div').querySelector('small').textContent=find(el.value)?.detail || '';
  if (d.end) render();
});

async function perform(exporting) {
  if (busy) return;
  busy = true;
  $('#export').disabled = true;
  try {
    const snapshot = structuredClone(form);
    snapshot.saved = true;
    if (exporting) {
      const folder = await window.ppr.exportFiles(snapshot);
      if (!folder) return;
      history = await window.ppr.history();
      notify('Акт и протокол сохранены в ' + folder);
    }
    await window.ppr.saveDraft(snapshot);
    form.saved = true;
    dirty = JSON.stringify({...form,saved:true}) !== JSON.stringify(snapshot);
    $('#draft-state').textContent = dirty ? 'Сохранение текущих параметров…' : 'Текущие параметры сохранены';
  } catch (error) { notify(report(error),true); }
  finally { busy=false; $('#export').disabled = false; }
}
$('#export').onclick = () => perform(true);

function newForm(type) {
  const today=new Date();
  const date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
  return {
    equipment:type, date, worker:6, worker2:0, people:[5,6,7],
    segments:[],
    conclusion:'Значения параметров не выходят за предельно допустимые величины. Изделие соответствует паспортным данным и пригодно к дальнейшей эксплуатации.'
  };
}

window.ppr.load().then(data => {
  catalog=data.catalog;
  models={tn:data.model,...data.equipmentData};
  intervals=data.intervals;
  forms=data.drafts || {};
  for (const [type,draft] of Object.entries(forms)) { draft.equipment=type; restoreIntervals(draft); }
  model=models.tn;
  form=forms.tn || (forms.tn=newForm('tn'));
  window.ppr.history().then(items => { history = items; if (nav === 'history') render(); }).catch(error => notify(report(error), true));
  render();
}).catch(error => { $('#workspace').textContent=report(error); });
