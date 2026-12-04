import { createState, EDITORS, filmCover, newFilm, STAGES, transitionIssues, upgradeDemoState } from './data.js';
import { openExports } from './exports.js';
import { openFilm } from './panel.js';

const storageKey = 'leff-suite.programme-demo.v1';
const $ = id => document.getElementById(id);

function load() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored && Array.isArray(stored.films) && Array.isArray(stored.blocks) && Number.isFinite(stored.edition)) return stored;
  } catch {
    // A blocked storage area or an interrupted local save can still run a fresh demo.
  }
  return createState();
}

let state = load();
let mode = 'board';
let assignedOnly = false;
let dragging = '';
let ignoreClickUntil = 0;
let noticeTimeout;
let storageWarning = false;

const loadedRevision = state.demoRevision;
upgradeDemoState(state);
if (state.demoRevision !== loadedRevision) save();

function announce(message, duration = 5200) {
  const region = $('notice');
  if (!region) return;
  clearTimeout(noticeTimeout);
  region.hidden = false;
  region.textContent = message;
  noticeTimeout = setTimeout(() => { region.hidden = true; }, duration);
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    if (!storageWarning) {
      storageWarning = true;
      announce('Browser storage unavailable. Edits last until this tab closes.');
    }
  }
}

function element(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label !== undefined) node.textContent = label;
  return node;
}

function button(text, className, action) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function option(value, name) {
  const node = element('option', '', name);
  node.value = value;
  return node;
}

function stageClass(stage) {
  return 'stage-' + stage.toLowerCase().replaceAll(' ', '-');
}

function picture(cover, className) {
  const image = element('img', className);
  image.src = new URL('./assets/still-' + cover + '.webp', import.meta.url).href;
  image.alt = '';
  image.draggable = false;
  image.decoding = 'async';
  return image;
}

function currentOwner(film) {
  return EDITORS.find(editor => editor.id === film.owner) || EDITORS[0];
}

function avatar(film) {
  const owner = currentOwner(film);
  const node = element('span', 'card-avatar', owner.initials);
  node.title = 'Assigned to ' + owner.name;
  node.setAttribute('aria-label', node.title);
  node.style.setProperty('--avatar-color', owner.color);
  node.style.backgroundColor = owner.color;
  return node;
}

function openCard(film, options = {}) {
  const opener = document.activeElement;
  const wasCard = opener?.dataset?.filmId;
  openFilm({
    film, state, save, ...options,
    onClose: () => {
      render();
      if (wasCard) {
        const container = mode === 'board' ? $('board') : $('table-view');
        const replacement = [...container.querySelectorAll('[data-film-id]')].find(item => item.dataset.filmId === wasCard);
        replacement?.focus({ preventScroll: true });
      }
    },
  });
}

function card(film) {
  const node = button('', 'film-card', () => {
    if (Date.now() > ignoreClickUntil) openCard(film);
  });
  node.setAttribute('aria-label', 'Open ' + film.title);
  node.dataset.filmId = film.id;
  node.draggable = true;
  const suggestion = film.stage === 'Suggested';
  const showDetails = !suggestion && state.boardDensity !== 'compact';
  node.classList.toggle('is-suggestion', suggestion);
  const content = element('span', 'card-content');
  if (showDetails) {
    const cover = filmCover(film);
    if (cover !== null) node.append(picture(cover, 'card-image'));
    const metadata = [film.year, film.country].filter(Boolean).join(' · ');
    if (metadata) content.append(element('span', 'card-country', metadata));
  }
  content.append(element('span', 'card-title', film.title || 'Untitled film'));
  if (film.director) content.append(element('span', 'card-director', film.director));
  if (film.stage === 'Written') content.append(element('span', 'card-language', 'Translate to ' + (film.source === 'nl' ? 'English' : 'Dutch')));
  const bottom = element('span', 'card-bottom');
  if (showDetails && film.duration) bottom.append(element('span', 'card-runtime', film.duration + ' min'));
  bottom.append(avatar(film));
  content.append(bottom);
  node.append(content);
  node.addEventListener('dragstart', event => {
    dragging = film.id;
    node.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', film.id);
  });
  node.addEventListener('dragend', () => {
    dragging = '';
    ignoreClickUntil = Date.now() + 160;
    node.classList.remove('is-dragging');
    for (const column of document.querySelectorAll('.is-dragover')) column.classList.remove('is-dragover');
  });
  return node;
}

function column(stage, films) {
  const node = element('section', 'column ' + stageClass(stage));
  node.setAttribute('aria-label', stage + ' films');
  const head = element('div', 'column-head');
  const dot = element('span', 'stage-dot ' + stageClass(stage));
  dot.setAttribute('aria-hidden', 'true');
  const name = element('h2', 'column-name', stage);
  head.append(dot, name, element('span', 'column-count', films.length));
  if (stage === 'Suggested') {
    const add = button('+', 'column-add', createFilmDialog);
    add.setAttribute('aria-label', 'Add film to Suggested');
    add.title = 'Suggest a film';
    head.append(add);
  }
  const cards = element('div', 'column-cards');
  for (const film of films) cards.append(card(film));
  if (!films.length) cards.append(element('p', 'column-empty', 'No films'));
  node.append(head, cards);
  node.addEventListener('dragover', event => {
    if (!dragging) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    node.classList.add('is-dragover');
  });
  node.addEventListener('dragleave', event => {
    if (!node.contains(event.relatedTarget)) node.classList.remove('is-dragover');
  });
  node.addEventListener('drop', event => {
    event.preventDefault();
    node.classList.remove('is-dragover');
    if (!dragging) return;
    const film = state.films.find(item => item.id === dragging && Number(item.edition) === Number(state.edition));
    dragging = '';
    ignoreClickUntil = Date.now() + 160;
    if (!film || film.stage === stage) return;
    const issues = transitionIssues(film, stage, state);
    if (issues.length) {
      announce('Before ' + stage + ': ' + issues.join(', ') + '.', 10000);
      return;
    }
    film.stage = stage;
    save();
    render();
    announce('Moved ' + film.title + ' to ' + stage + '.');
  });
  return node;
}

function listView(films) {
  if (!films.length) return element('p', 'column-empty', 'No matching films.');
  const table = element('table', 'view-table');
  const thead = element('thead');
  const headings = element('tr');
  for (const name of ['Film', 'Stage', 'Assigned to', 'Runtime']) {
    const th = element('th', '', name);
    th.scope = 'col';
    headings.append(th);
  }
  thead.append(headings);
  const body = element('tbody');
  for (const film of films) {
    const row = element('tr');
    const titleCell = element('td');
    const open = button('', 'table-film', () => openCard(film));
    open.dataset.filmId = film.id;
    open.setAttribute('aria-label', 'Open ' + film.title);
    const info = element('span');
    info.append(element('strong', '', film.title), element('small', '', film.director));
    const cover = filmCover(film);
    if (cover !== null && film.stage !== 'Suggested') open.append(picture(cover, 'table-still'));
    open.append(info);
    titleCell.append(open);
    const stage = element('td');
    const label = element('span', 'table-stage');
    label.append(element('span', 'stage-dot ' + stageClass(film.stage)), document.createTextNode(film.stage));
    stage.append(label);
    row.append(titleCell, stage, element('td', '', currentOwner(film).name), element('td', '', film.duration ? film.duration + ' min' : ''));
    body.append(row);
  }
  table.append(thead, body);
  return table;
}

function matchingFilms() {
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const search = normalize($('search').value).trim();
  return state.films.filter(film => Number(film.edition) === Number(state.edition)
    && (!assignedOnly || film.owner === state.editor)
    && (!search || [film.title, film.director, film.copy?.en?.title, film.copy?.nl?.title, film.country, film.stage].some(value => normalize(value).includes(search))));
}

function scrollControls() {
  const board = $('board');
  const start = board.scrollLeft <= 2;
  const end = board.scrollLeft + board.clientWidth >= board.scrollWidth - 2;
  if ($('previous-columns')) $('previous-columns').disabled = mode !== 'board' || start;
  if ($('next-columns')) $('next-columns').disabled = mode !== 'board' || end;
}

function toggle(node, active) {
  node.setAttribute('aria-pressed', String(active));
  node.classList.toggle('is-active', active);
}

function render() {
  const board = $('board');
  const table = $('table-view');
  const films = matchingFilms();
  const editionSelect = $('edition');
  const profileSelect = $('profile');
  const years = [...new Set([state.edition, ...state.films.map(film => Number(film.edition))])].sort((a, b) => b - a);
  editionSelect.replaceChildren(...years.map(year => option(year, String(year))));
  editionSelect.value = String(state.edition);
  profileSelect.replaceChildren(...EDITORS.map(editor => option(editor.id, editor.name)));
  profileSelect.value = state.editor;
  if ($('edition-caption')) $('edition-caption').textContent = state.edition;
  if ($('film-count')) $('film-count').textContent = films.length + (films.length === 1 ? ' film' : ' films');
  if ($('view-name')) $('view-name').textContent = 'Film board';
  toggle($('mine'), assignedOnly);
  const home = document.querySelector('.side-nav a[href="#workspace-board"]');
  home?.classList.toggle('route-current', !assignedOnly);
  if (home) {
    if (assignedOnly) home.removeAttribute('aria-current');
    else home.setAttribute('aria-current', 'page');
  }
  toggle($('board-view'), mode === 'board');
  toggle($('list-view'), mode === 'list');
  const compact = state.boardDensity === 'compact';
  toggle($('compact-board'), compact);
  $('compact-board').hidden = mode !== 'board';
  board.classList.toggle('is-compact', compact);
  board.hidden = mode !== 'board';
  table.hidden = mode !== 'list';
  if (mode === 'board') {
    board.replaceChildren(...STAGES.map(stage => column(stage, films.filter(film => film.stage === stage))));
  } else {
    table.replaceChildren(listView(films));
  }
  requestAnimationFrame(scrollControls);
}

function localDialog(title) {
  const dialog = element('dialog', 'local-dialog');
  dialog.setAttribute('aria-label', title);
  dialog.append(element('h2', '', title));
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  return dialog;
}

function createFilmDialog() {
  const dialog = localDialog('New film');
  const form = element('form');
  function intakeField(name) {
    const label = element('label', 'local-dialog-field', name);
    const input = element('input');
    input.type = 'text';
    input.maxLength = 180;
    input.required = true;
    input.autocomplete = 'off';
    input.addEventListener('input', () => input.setCustomValidity(''));
    label.append(input);
    form.append(label);
    return input;
  }
  const title = intakeField('Working title');
  const director = intakeField('Director');
  const directory = element('datalist');
  directory.id = 'known-directors';
  for (const person of state.filmmakers || []) directory.append(option(person.name, person.name));
  director.setAttribute('list', directory.id);
  form.append(directory);
  const actions = element('div', 'local-dialog-actions');
  const submit = element('button', 'primary-action', 'Create film');
  submit.type = 'submit';
  actions.append(button('Cancel', '', () => dialog.close()), submit);
  form.append(actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    for (const field of [title, director]) {
      if (!field.value.trim()) {
        field.setCustomValidity(field === title ? 'Enter a working title.' : 'Enter a director.');
        field.reportValidity();
        return;
      }
    }
    const film = newFilm(title.value.trim(), state.editor, state.edition, director.value.trim(), state);
    state.films.push(film);
    save();
    dialog.close();
    $('search').value = '';
    render();
    $('board').scrollLeft = 0;
    openCard(film);
  });
  dialog.append(form);
  dialog.showModal();
  title.focus();
}

function resetDialog() {
  const dialog = localDialog('Reset demo?');
  dialog.append(element('p', '', 'Restore the fictional programme and remove edits and saved presets from this browser.'));
  const actions = element('div', 'local-dialog-actions');
  const cancel = button('Cancel', '', () => dialog.close());
  actions.append(cancel, button('Reset demo', 'primary-action', () => {
    const density = state.boardDensity;
    state = createState();
    state.boardDensity = density;
    mode = 'board';
    assignedOnly = false;
    $('search').value = '';
    save();
    dialog.close();
    render();
    $('board').scrollLeft = 0;
    announce('Demo reset.');
  }));
  dialog.append(actions);
  dialog.showModal();
  cancel.focus();
}

$('new-film').addEventListener('click', () => createFilmDialog());
$('export-top').addEventListener('click', () => openExports(state, save));
$('reset').addEventListener('click', resetDialog);
export function startCoWriting() {
  const film = state.films.find(item => item.id === 'card-2027-what-water-keeps');
  if (!film) return;
  if (state.edition !== film.edition) {
    state.edition = film.edition;
    assignedOnly = false;
    $('search').value = '';
    save();
    render();
  }
  openCard(film, { tab: 'Writing', autoplay: true });
}
$('search').addEventListener('input', render);
$('mine').addEventListener('click', () => { assignedOnly = !assignedOnly; render(); });
$('profile').addEventListener('change', event => { state.editor = event.target.value; save(); render(); });
$('edition').addEventListener('change', event => {
  state.edition = Number(event.target.value);
  $('search').value = '';
  $('board').scrollLeft = 0;
  save();
  render();
});
$('board-view').addEventListener('click', () => { mode = 'board'; render(); });
$('list-view').addEventListener('click', () => { mode = 'list'; render(); });
$('compact-board').addEventListener('click', () => {
  state.boardDensity = state.boardDensity === 'compact' ? 'comfortable' : 'compact';
  save();
  render();
});
$('board').addEventListener('scroll', scrollControls, { passive: true });
for (const [id, sign] of [['previous-columns', -1], ['next-columns', 1]]) {
  $(id)?.addEventListener('click', () => {
    const board = $('board');
    const columns = board.querySelectorAll('.column');
    const step = columns.length > 1 ? columns[1].offsetLeft - columns[0].offsetLeft : board.clientWidth;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    board.scrollBy({ left: step * sign, behavior: reduced ? 'instant' : 'smooth' });
  });
}
for (const home of document.querySelectorAll('a[href="#workspace-board"]')) {
  home.addEventListener('click', () => {
    assignedOnly = false;
    mode = 'board';
    $('search').value = '';
    render();
  });
}
new ResizeObserver(scrollControls).observe($('board'));
render();
