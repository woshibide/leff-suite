import { filmmakerBio, isSelected, STAGES } from './data.js';

const legacy = ['location', 'date', 'time', 'block', 'title', 'director', 'country', 'year', 'duration', 'synopsis', 'full description', 'tickets link'];
const filmColumns = [...legacy, 'edition', 'stage', 'biography', 'still credits', 'stills', 'film acquired'];
const contacts = ['email', 'name', 'role', 'phone', 'films', 'outcome'];
const templates = [
  { id: 'prepared', name: 'Prepared programme', kind: 'programme', filter: 'Prepared', columns: filmColumns },
  { id: 'selected-contacts', name: 'Selected contacts', kind: 'contacts', filter: 'selected', columns: contacts },
  { id: 'passed-contacts', name: 'Passed contacts', kind: 'contacts', filter: 'Passed', columns: contacts },
  { id: 'selected-films', name: 'Selected films', kind: 'films', filter: 'selected', columns: ['title', 'director', 'year', 'duration', 'country', 'stage'] },
  { id: 'programme-en', name: 'Programme CSV (English)', kind: 'programme', filter: 'Prepared', lang: 'en', columns: legacy },
  { id: 'programme-nl', name: 'Programme CSV (Dutch)', kind: 'programme', filter: 'Prepared', lang: 'nl', columns: legacy },
];
const numbered = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const clean = value => String(value ?? '').trim();
const canonicalEmail = value => clean(value).toLowerCase();

function el(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') element.className = value;
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else element.setAttribute(key, String(value));
  }
  for (const child of children.flat()) if (child !== null && child !== undefined) element.append(child);
  return element;
}

function eligible(stage, filter) {
  if (filter === 'all') return true;
  if (filter === 'selected') return isSelected(stage);
  return stage === filter;
}

function buildContacts(allFilms, chosen) {
  const outcomes = new Map();
  for (const film of allFilms) {
    const outcome = isSelected(film.stage) ? 'Selected' : film.stage === 'Passed' ? 'Passed' : '';
    if (!outcome) continue;
    for (const person of film.contacts || []) {
      const email = canonicalEmail(person.email);
      if (!outcomes.has(email)) outcomes.set(email, new Set());
      outcomes.get(email).add(outcome);
    }
  }
  const people = new Map();
  for (const film of chosen) {
    for (const person of film.contacts || []) {
      const email = canonicalEmail(person.email);
      if (!email) continue;
      if (!people.has(email)) people.set(email, { email, name: new Set(), role: new Set(), phone: new Set(), films: new Set() });
      const record = people.get(email);
      for (const key of ['name', 'role', 'phone']) if (clean(person[key])) record[key].add(clean(person[key]));
      record.films.add(film.title);
    }
  }
  return [...people.values()].map(row => {
    const record = { email: row.email };
    for (const field of ['name', 'role', 'phone', 'films']) record[field] = [...row[field]].join(' / ');
    const types = outcomes.get(row.email) || new Set();
    record.outcome = types.size > 1 ? 'Mixed outcomes' : [...types].join('') || 'Undecided';
    return record;
  }).sort((a, b) => a.email.localeCompare(b.email));
}

function filmRecord(film, showing, lang, state) {
  const copy = film.copy?.[lang] || {};
  const people = (film.creditIds || []).map(id => state.filmmakers?.find(person => person.id === id)).filter(Boolean);
  const biography = people.length
    ? people.map(person => filmmakerBio(person, film.edition)[lang]).filter(Boolean).join(' / ')
    : film.bios?.[lang];
  return {
    location: showing?.venue, date: showing?.date, time: showing?.time, block: showing?.titles?.[lang] || showing?.title,
    title: copy.title || film.title, director: film.localized?.[lang]?.director || copy.director || film.director,
    country: film.localized?.[lang]?.country || copy.country || film.country,
    year: film.year, duration: film.duration, synopsis: copy.synopsis, 'full description': copy.description,
    'tickets link': showing?.tickets?.[lang], edition: film.edition, stage: film.stage,
    biography, 'still credits': (film.stills || []).map(still => still.credit).join(' / '),
    stills: (film.stills || []).length, 'film acquired': film.acquired ? 'Yes' : '',
  };
}

export function exportRows(state, config) {
  const films = state.films.filter(film => Number(film.edition) === Number(config.edition));
  const chosen = films.filter(film => eligible(film.stage, config.filter));
  if (config.kind === 'contacts') return buildContacts(films, chosen);
  return chosen.flatMap(film => {
    const showings = config.kind === 'programme' && film.screenings?.length
      ? film.screenings.map(id => state.blocks.find(block => block.id === id)) : [null];
    return showings.map(showing => filmRecord(film, showing, config.lang, state));
  });
}

export function formatCsv(columns, rows) {
  const escape = value => {
    let text = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const lines = [columns, ...rows.map(row => columns.map(key => row[key]))];
  return lines.map(line => line.map(escape).join(',')).join('\r\n') + '\r\n';
}

function setupStyle() {
  if (document.getElementById('export-style')) return;
  const style = el('style', { id: 'export-style' });
  style.textContent = `
    .export-sheet {width:min(860px,calc(100% - 24px));max-width:100%;max-height:90dvh;overflow:auto;box-sizing:border-box;border:1px solid #332f31;padding:0;border-radius:10px;background:#fbfaf6;color:#292728;box-shadow:0 16px 70px #14131635;font:14px/1.45 Arial,sans-serif}
    .export-sheet::backdrop {background:rgba(34,35,39,.38)}
    .export-sheet *{box-sizing:border-box}
    .export-sheet button,.export-sheet input,.export-sheet select{font:inherit;color:inherit}
    .export-sheet button,.export-sheet select{cursor:pointer}
    .export-sheet button:focus-visible,.export-sheet :is(input,select,summary):focus-visible{outline:2px solid #6b708c;outline-offset:2px}
    .export-sheet header,.export-sheet footer,.export-sheet .ex-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .export-sheet header,.export-sheet footer{padding:17px 22px}
    .export-sheet header{border-bottom:1px solid #d2d1cc}
    .export-sheet h2,.export-sheet h3,.export-sheet p{margin:0}
    .export-sheet h2{font-size:23px;letter-spacing:-.04em}
    .export-sheet .ex-body{padding:20px 22px;display:grid;gap:17px}
    .export-sheet .ex-pickers{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px}
    .export-sheet label,.export-sheet .ex-label{display:grid;gap:4px;font-size:12px;font-weight:600}
    .export-sheet select,.export-sheet input[type=text]{border:1px solid #bbb9b2;background:white;padding:7px;border-radius:4px;max-width:100%;min-width:0;width:100%;height:36px}
    .export-sheet details{border:1px solid #d2d1cc;border-radius:5px;padding:8px 12px}
    .export-sheet summary{cursor:pointer;font-weight:600}
    .export-sheet .ex-heading h3{font-size:15px}
    .export-sheet .ex-columns{padding:3px 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 11px}
    .export-sheet .ex-columns>div{display:flex;align-items:center;gap:3px;min-width:0}
    .export-sheet .ex-columns label{min-width:0;display:flex;align-items:center;flex:1;text-transform:capitalize;font-weight:400}
    .export-sheet .ex-columns input{accent-color:#625f54}
    .export-sheet button{background:white;border:1px solid #ccc9c2;border-radius:4px;padding:6px 10px;min-height:32px;line-height:1.15}
    .export-sheet .ex-chevron{padding:1px 3px;min-height:23px;background:transparent}
    .export-sheet button[disabled]{opacity:.38;cursor:default}
    .export-sheet .ex-primary{background:#eeef42;border:1px solid #39372f;font-weight:600}
    .export-sheet .ex-preview{max-height:230px;overflow:auto;border:1px solid #d2d1cc;border-radius:5px;margin-top:6px}
    .export-sheet table{border-collapse:collapse;text-align:left;font-size:12px;width:100%}
    .export-sheet td,.export-sheet th{padding:7px 8px;border-bottom:1px solid #dddcd6;min-width:90px;max-width:270px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .export-sheet th{background:#e7e8e3;position:sticky;top:0;text-transform:capitalize}
    .export-sheet .ex-note,.export-sheet .ex-count{color:#656561;font-size:12px}
    .export-sheet .ex-mixed{background:#f4ecb6;padding:6px 8px;border-radius:3px;font-size:12px}
    .export-sheet .ex-save{display:flex;align-items:end;gap:7px;margin-top:10px}
    .export-sheet .ex-save label{max-width:300px;flex:1}
    .export-sheet .ex-grid{display:grid;gap:10px;padding:11px 0 3px}
    .export-sheet footer{border-top:1px solid #d2d1cc;justify-content:flex-end}
  `;
  document.head.append(style);
}

function picker(label, value, choices, onChange) {
  const select = el('select', { 'aria-label': label });
  for (const [key, name] of choices) select.append(el('option', { value: key }, name));
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  return el('label', {}, label, select);
}

function downloadCsv(filename, text) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }));
  const link = el('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function openExports(state, save = () => {}) {
  setupStyle();
  state.presets ||= [];
  const dialog = el('dialog', { class: 'export-sheet', 'aria-label': 'Export CSV' });
  const allTemplates = () => [...templates, ...state.presets];
  const initial = templates[0];
  const config = { ...initial, columns: [...initial.columns], lang: 'en', edition: state.edition };
  let expanded = false;
  let feedback = '';
  let presetName = '';
  function choosePreset(id) {
    const template = allTemplates().find(item => item.id === id);
    Object.assign(config, template, { lang: template.lang || config.lang, columns: [...template.columns] });
    feedback = '';
    render();
  }
  function manageColumns() {
    const possible = config.kind === 'contacts' ? contacts : filmColumns;
    const ordered = [...config.columns, ...possible.filter(key => !config.columns.includes(key))];
    const list = el('div', { class: 'ex-columns' });
    for (const key of ordered) {
      const idx = config.columns.indexOf(key);
      const check = el('input', { type: 'checkbox', 'aria-label': 'Include column ' + key });
      check.checked = idx >= 0;
      check.addEventListener('change', () => {
        if (check.checked) config.columns.push(key);
        else config.columns = config.columns.filter(k => k !== key);
        render();
      });
      const row = el('div', {}, el('label', {}, check, key));
      if (idx >= 0) {
        for (const [direction, symbol] of [[-1, '←'], [1, '→']]) {
          const to = idx + direction;
          const move = el('button', { type: 'button', class: 'ex-chevron', 'aria-label': 'Move ' + key + (direction < 0 ? ' earlier' : ' later') }, symbol);
          move.disabled = to < 0 || to >= config.columns.length;
          move.addEventListener('click', () => {
            [config.columns[to], config.columns[idx]] = [config.columns[idx], config.columns[to]];
            render();
          });
          row.append(move);
        }
      }
      list.append(row);
    }
    return list;
  }
  function render() {
    const previousControl = dialog.contains(document.activeElement) ? document.activeElement : null;
    const focusKey = previousControl?.getAttribute('aria-label');
    const rows = exportRows(state, config);
    const header = el('header', {}, el('h2', {}, 'Export CSV'), el('button', { type: 'button', 'aria-label': 'Close export', onclick: () => dialog.close() }, 'Close'));
    const templateSelect = picker('Template', config.id, allTemplates().map(item => [item.id, item.name]), choosePreset);
    const editions = [...new Set([config.edition, state.edition, ...state.films.map(f => f.edition)])].sort((a, b) => b - a);
    const editionSelect = picker('Edition', config.edition, editions.map(y => [y, String(y)]), value => { config.edition = Number(value); render(); });
    const languageSelect = picker('Language', config.lang, [['en', 'English'], ['nl', 'Dutch']], value => { config.lang = value; render(); });
    if (config.kind === 'contacts') languageSelect.querySelector('select').disabled = true;
    const advanced = el('details', {}, el('summary', {}, 'Filters and columns'));
    advanced.open = expanded;
    advanced.addEventListener('toggle', () => { if (advanced.isConnected) expanded = advanced.open; });
    const filters = [['all', 'All films'], ['selected', 'Selected, including later stages'], ...STAGES.map(stage => [stage, stage + ' only'])];
    const filter = picker('Status filter', config.filter, filters, value => { config.filter = value; render(); });
    const nameInput = el('input', { type: 'text', 'aria-label': 'New shared preset', maxlength: 64, placeholder: 'e.g. Print handoff', value: presetName });
    nameInput.addEventListener('input', () => { presetName = nameInput.value; });
    const presetButton = el('button', { type: 'button', 'aria-label': 'Save preset', onclick: () => {
      const name = presetName.trim();
      if (!name || !config.columns.length) {
        feedback = !name ? 'Enter a preset name.' : 'Choose at least one column.';
        render();
        return;
      }
      if (allTemplates().some(item => item.name.toLowerCase() === name.toLowerCase())) {
        feedback = 'Choose a name different from existing templates.';
        render();
        return;
      }
      const id = 'preset-' + Date.now().toString(36);
      state.presets.push({ id, name, kind: config.kind, filter: config.filter, lang: config.lang, columns: [...config.columns] });
      config.id = id;
      config.name = name;
      presetName = '';
      feedback = 'Preset saved for all demo profiles in this browser.';
      save();
      render();
    } }, 'Save preset');
    advanced.append(el('div', { class: 'ex-grid' }, filter, el('span', { class: 'ex-label' }, 'Columns in export order'), manageColumns(),
      el('div', { class: 'ex-save' }, el('label', {}, 'New shared preset', nameInput), presetButton),
      feedback && el('p', { class: 'ex-note', role: 'status' }, feedback)));
    const content = el('div', { class: 'ex-body' }, el('div', { class: 'ex-pickers' }, templateSelect, editionSelect, languageSelect), advanced);
    const preview = el('section', {}, el('div', { class: 'ex-heading' }, el('h3', {}, 'Preview'), el('span', { class: 'ex-count' }, numbered(rows.length, 'row') + ' · ' + numbered(config.columns.length, 'column'))));
    if (config.columns.length && rows.length) {
      const table = el('table', {}, el('thead', {}, el('tr', {}, config.columns.map(k => el('th', { scope: 'col' }, k)))));
      table.append(el('tbody', {}, rows.slice(0, 8).map(row => el('tr', {}, config.columns.map(k => el('td', { title: String(row[k] ?? '') }, String(row[k] ?? '')))))));
      preview.append(el('div', { class: 'ex-preview' }, table));
      if (rows.length > 8) preview.append(el('p', { class: 'ex-note' }, 'First 8 rows shown. Download includes all matching rows.'));
    } else preview.append(el('p', { class: 'ex-note' }, config.columns.length ? 'No records match this edition and filter.' : 'Choose at least one column.'));
    if (rows.some(row => row.outcome === 'Mixed outcomes')) preview.append(el('p', { class: 'ex-mixed' }, 'Mixed outcomes: one or more contacts supplied both selected and passed films. Review before contacting.'));
    content.append(preview);
    const download = el('button', { type: 'button', class: 'ex-primary', onclick: () => {
      const name = config.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      downloadCsv('leff-' + config.edition + '-' + name + '-' + config.lang + '.csv', formatCsv(config.columns, rows));
    } }, 'Download CSV');
    download.disabled = !rows.length || !config.columns.length;
    dialog.replaceChildren(header, content, el('footer', {}, download));
    if (focusKey && dialog.open) {
      const next = [...dialog.querySelectorAll('[aria-label]')].find(item => item.getAttribute('aria-label') === focusKey);
      next?.focus({ preventScroll: true });
    }
  }
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.addEventListener('click', event => { if (event.target === dialog) {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  } });
  document.body.append(dialog);
  render();
  dialog.showModal();
  return dialog;
}
