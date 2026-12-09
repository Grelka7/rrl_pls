'use strict';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
let catalog, model, form;
let nav = 'form', tab = 'general', segmentIndex = 0, dirty = false, busy = false;
let editing, removing, noticeTimer;
const find = id => catalog.find(item => item.id === Number(id));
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
  $('#draft-state').textContent = 'Есть изменения';
}

function selectBox(label, kind, value, binding) {
  const options = catalog.filter(x => x.kind === kind).map(x =>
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
    ${selectBox('Работы провёл', 'person', form.worker, 'data-key="worker"')}</div></section>
    <section class="card"><h2>Состав комиссии</h2><div class="commission">${personLabels.map((label, i) =>
      `<div>${selectBox(label, 'person', form.people[i], `data-person="${i}"`)}<small>${esc(find(form.people[i])?.detail || 'Должность из справочника')}</small></div>`
    ).join('')}</div></section>
    <section class="card"><h2>Заключение комиссии</h2><label class="field"><span class="sr-only">Текст заключения для акта</span><textarea rows="3" maxlength="1600" data-key="conclusion">${esc(form.conclusion)}</textarea></label></section>
    </div><aside class="summary"><section class="card packet"><div class="mini-mark" aria-hidden="true">▤</div><h2>Комплект документов</h2>
    <div class="fileline"><strong>Акт проверки</strong><small>DOCX</small></div><div class="fileline"><strong>Протокол измерений</strong><small>XLSX</small></div></section>
    <section class="card"><h2>Участки связи</h2><ul class="routes">${form.segments.map((s, i) =>
      `<li><button data-route="${i}">${esc(route(s))}<span aria-hidden="true">›</span></button></li>`).join('')}</ul></section></aside></div>`;
}

function readingsTable(s, counters) {
  const rows = model.rows.filter(field => (field.row >= 30) === counters);
  const title = counters ? 'Ошибки за 24 часа' : 'Параметры радиомодулей';
  return `<section class="card"><h2>${title}</h2><div class="scroll-table"><table class="measure"><thead>
    <tr><th rowspan="${counters ? 1 : 2}">Параметр</th>${[s.left, s.right].map(id => `<th colspan="${counters ? 1 : 2}">${esc(siteName(id))}</th>`).join('')}</tr>
    ${counters ? '' : '<tr><th>Модуль 1</th><th>Модуль 2</th><th>Модуль 1</th><th>Модуль 2</th></tr>'}</thead><tbody>
    ${rows.map(({row,label,unit}) => `<tr><th scope="row">${esc(label)}${unit && unit !== '─' ? `<small>${esc(unit)}</small>` : ''}</th>${s.readings[row].map((value, i) =>
      `<td colspan="${row === 9 ? 2 : 1}"><input aria-label="${esc(label)} · ${i + 1}" data-row="${row}" data-col="${i}" inputmode="${[12,19].includes(row) ? 'text' : 'decimal'}" value="${esc(value)}"></td>`).join('')}</tr>`).join('')}
    </tbody></table></div></section>`;
}

function protocolView() {
  const s = form.segments[segmentIndex];
  return `<div class="stack"><section class="card"><div class="card-head"><h2>Участок связи</h2><div class="segments">${form.segments.map((_, i) =>
    `<button data-route="${i}" class="${i === segmentIndex ? 'selected' : ''}">Участок ${i+1}</button>`).join('')}</div></div>
    <div class="fields">${selectBox('Первый узел', 'site', s.left, 'data-end="left"')}${selectBox('Второй узел', 'site', s.right, 'data-end="right"')}</div>
    <p class="hint">Для новой карточки взяты параметры образца. Внесите результаты текущих измерений.</p></section>
    ${readingsTable(s,false)}${readingsTable(s,true)}
    <section class="card"><h2>Состояние кабелей</h2><div class="fields">${['Балансный кабель трафика','Радиокабель'].flatMap((label,k) => [s.left,s.right].map((site,j) => {
      const n=k*2+j;
      return `<label class="field">${esc(label)} · ${esc(siteName(site))}<select data-cable="${n}"><option value="1" ${s.cables[n] ? 'selected' : ''}>Исправен</option><option value="0" ${s.cables[n] ? '' : 'selected'}>Неисправен</option></select></label>`;
    })).join('')}</div></section>
    <details class="card"><summary>Справочные данные для расчётов</summary><p class="hint">Excel пересчитает уровень приёма и усиление антенны при открытии протокола.</p><div class="fields">${Object.entries(s.reference).map(([key,v]) =>
      `<label class="field">${esc(referenceLabels[key] || key)}<input data-ref="${key}" inputmode="decimal" value="${esc(v)}"></label>`).join('')}</div></details>
    <section class="card"><h2>Комментарии и наблюдения</h2><textarea rows="2" maxlength="800" aria-label="Комментарии по участку" data-comment>${esc(s.comment)}</textarea></section></div>`;
}

function catalogView() {
  const kind = nav === 'sites' ? 'site' : 'person';
  const records = catalog.filter(x => x.kind === kind);
  const desc = kind === 'site' ? 'Название для акта' : 'Должность';
  return `<section class="card directory"><table><thead><tr><th>${kind === 'site' ? 'Объект в протоколе' : 'Фамилия и инициалы'}</th><th>${desc}</th>${kind === 'site' ? '<th>Сокращение</th>' : ''}<th></th></tr></thead><tbody>
    ${records.map(x => `<tr><th scope="row">${esc(x.name)}</th><td>${esc(x.detail)}</td>${kind === 'site' ? `<td>${esc(x.code)}</td>` : ''}<td class="row-actions"><button data-edit="${x.id}">Изменить</button><button data-remove="${x.id}" aria-label="Удалить ${esc(x.name)}" title="Удалить">×</button></td></tr>`).join('')}
    </tbody></table>${records.length ? '' : '<p class="hint">Справочник пуст. Добавьте первую запись.</p>'}</section>`;
}

function render() {
  const atForm = nav === 'form';
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === nav));
  $('#section-label').textContent = atForm ? 'ОФОРМЛЕНИЕ ДОКУМЕНТОВ' : 'СПРАВОЧНИК';
  $('#page-title').textContent = atForm ? 'Карточка проверки' : nav === 'sites' ? 'Объекты связи' : 'Сотрудники';
  $('#head-action').innerHTML = atForm ? '' : `<button class="primary" data-add>＋ ${nav === 'sites' ? 'Добавить объект' : 'Добавить сотрудника'}</button>`;
  $('#workspace').innerHTML = atForm ? tabs() + (tab === 'general' ? generalView() : protocolView()) : catalogView();
  $('#actions').hidden = !atForm;
  $('#draft-state').textContent = dirty ? 'Есть изменения' : form.saved ? 'Черновик сохранён' : 'Новая карточка';
}

function field(label,key,value,max=160) {
  return `<label class="field">${label}<input required maxlength="${max}" name="${key}" value="${esc(value)}"></label>`;
}
function showEditor(id) {
  const site = nav === 'sites';
  editing = id ? find(id) : {kind: site ? 'site' : 'person'};
  $('#record-title').textContent = site ? 'Карточка объекта' : 'Карточка сотрудника';
  $('#record-fields').innerHTML = field(site ? 'Название в протоколе' : 'Фамилия и инициалы','name',editing.name) +
    field(site ? 'Название в акте' : 'Должность','detail',editing.detail) +
    (site ? field('Сокращение для вкладки Excel','code',editing.code,25) : '');
  $('#record-error').textContent = '';
  $('#record-dialog').showModal();
}
$('#record-form').addEventListener('submit',async e => {
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  try {
    catalog = await window.ppr.saveRecord({...editing,code:'',...Object.fromEntries(new FormData(e.target))});
    $('#record-dialog').close();
    render();
  } catch (error) { $('#record-error').textContent = report(error); }
  finally { button.disabled = false; }
});
$('#confirm-delete').onclick = async () => {
  $('#confirm-delete').disabled = true;
  try {
    catalog = await window.ppr.removeRecord(removing);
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
  if ('close' in d) { $('#record-dialog').close(); return; }
  if ('add' in d || 'edit' in d) { showEditor(Number(d.edit)); return; }
  if ('remove' in d) {
    removing=Number(d.remove);
    $('#delete-name').textContent = find(removing).name + '. Если запись выбрана в карточке, потребуется выбрать замену.';
    $('#delete-dialog').showModal();
    return;
  }
  if (d.nav) nav=d.nav;
  else if (d.tab) tab=d.tab;
  else if ('route' in d) { tab='protocol'; segmentIndex=Number(d.route); }
  else return;
  render();
  window.scrollTo(0,0);
});
$('#workspace').addEventListener('input',e => {
  const el=e.target, d=el.dataset, s=form.segments[segmentIndex];
  if (d.key) form[d.key]=d.key === 'worker' ? Number(el.value) : el.value;
  else if ('person' in d) form.people[Number(d.person)]=Number(el.value);
  else if (d.end) s[d.end]=Number(el.value);
  else if ('row' in d) s.readings[d.row][Number(d.col)]=el.value;
  else if (d.ref) s.reference[d.ref]=el.value;
  else if ('comment' in d) s.comment=el.value;
  else if ('cable' in d) s.cables[Number(d.cable)]=el.value === '1';
  else return;
  markDirty();
  if ('person' in d) el.closest('div').querySelector('small').textContent=find(el.value)?.detail || '';
  if (d.end) render();
});

async function perform(exporting) {
  if (busy) return;
  busy = true;
  $('#save').disabled = $('#export').disabled = true;
  try {
    const snapshot = structuredClone(form);
    snapshot.saved = true;
    if (exporting) {
      const folder = await window.ppr.exportFiles(snapshot);
      if (!folder) return;
      notify('Акт и протокол сохранены в ' + folder);
    }
    await window.ppr.saveDraft(snapshot);
    form.saved = true;
    dirty = JSON.stringify({...form,saved:true}) !== JSON.stringify(snapshot);
    $('#draft-state').textContent = dirty ? 'Есть изменения' : 'Черновик сохранён';
  } catch (error) { notify(report(error),true); }
  finally { busy=false; $('#save').disabled = $('#export').disabled = false; }
}
$('#save').onclick = () => perform(false);
$('#export').onclick = () => perform(true);

window.ppr.load().then(data => {
  catalog=data.catalog;
  model=data.model;
  const today=new Date();
  const date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
  form=data.draft || {
    date, worker:6, people:[5,6,7], segments:model.segments.map(({refLabels,...rest}) => structuredClone(rest)),
    conclusion:'Значения параметров не выходят за предельно допустимые величины. Изделие соответствует паспортным данным и пригодно к дальнейшей эксплуатации.'
  };
  render();
}).catch(error => { $('#workspace').textContent=report(error); });

