import { EDITORS, STAGES, filmCover, filmmakerBio, newEditionFilm, transitionIssues } from './data.js';
import { mountWriting } from './writing.js';

const stylesheet = document.createElement('link');
stylesheet.rel = 'stylesheet';
stylesheet.href = new URL('./panel.css', import.meta.url).href;
document.head.append(stylesheet);

function el(tag, className = '', value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function action(text, handler, className = 'fp-button') {
  const button = el('button', className, text);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function section(title, toolbar, collapsed = false) {
  if (collapsed) {
    const fold = el('details', 'fp-section fp-fold');
    fold.append(el('summary', '', title));
    if (toolbar) fold.append(toolbar);
    return fold;
  }
  const block = el('section', 'fp-section');
  const header = el('div', 'fp-section-heading');
  header.append(el('h3', '', title));
  if (toolbar) header.append(toolbar);
  block.append(header);
  return block;
}

function field(title, control) {
  const label = el('label', 'fp-field');
  label.append(el('span', 'fp-label', title), control);
  return label;
}

function control(value, onChange, options = {}) {
  const { type = 'text', placeholder = '', multiline = false, required = false } = options;
  const input = el(multiline ? 'textarea' : 'input', 'fp-input');
  if (!multiline) input.type = type;
  input.placeholder = placeholder;
  input.required = required;
  input.value = value ?? '';
  if (onChange) input.addEventListener('input', () => onChange(input.value));
  return input;
}

function select(value, values, onChange) {
  const input = el('select', 'fp-select');
  for (const item of values) {
    const [id, name] = Array.isArray(item) ? item : [item, item];
    const option = el('option', '', name);
    option.value = id;
    input.append(option);
  }
  input.value = value ?? '';
  if (onChange) input.addEventListener('change', () => onChange(input.value));
  return input;
}

function image(cover, alt = '') {
  const img = el('img', 'fp-still-image');
  img.src = new URL('./assets/still-' + (Number(cover) || 0) + '.webp', import.meta.url).href;
  img.alt = alt;
  return img;
}

function check(label, checked, onChange) {
  const wrap = el('label', 'fp-check');
  const input = el('input');
  input.type = 'checkbox';
  input.checked = Boolean(checked);
  input.addEventListener('change', () => onChange(input.checked));
  wrap.append(input, el('span', '', label));
  return wrap;
}

function editableField(label, object, key, ctx, options) {
  return field(label, control(object[key], value => {
    object[key] = value;
    ctx.persist();
  }, options));
}

function statusMessage(message, kind = '') {
  const node = el('p', 'fp-message ' + kind, message);
  node.setAttribute('role', 'status');
  return node;
}

function directorEditor(ctx, onChange) {
  const { film, state, persist } = ctx;
  const directory = state.filmmakers ??= [];
  // Earlier demo saves stored a single director credit and a pair of biographies.
  for (const card of state.films) {
    if (Array.isArray(card.creditIds)) continue;
    card.creditIds = [];
    if (!card.director) continue;
    let person = directory.find(item => item.name === card.director);
    if (!person) {
      person = { id: 'director-' + crypto.randomUUID(), name: card.director, biosByEdition: {} };
      directory.push(person);
    }
    person.biosByEdition[card.edition] ??= { ...card.bios };
    card.creditIds.push(person.id);
  }
  const group = el('details', 'fp-disclosure');
  group.open = !film.creditIds.length;
  group.append(el('summary', '', 'Director credits and biographies'));
  const inner = el('div');
  const version = person => {
    person.biosByEdition ??= {};
    person.biosByEdition[film.edition] ??= { ...filmmakerBio(person, film.edition) };
    return person.biosByEdition[film.edition];
  };
  function update() {
    for (const card of state.films.filter(card => card.edition === film.edition)) {
      const people = (card.creditIds || []).map(id => directory.find(person => person.id === id)).filter(Boolean);
      card.director = people.map(person => person.name).join(', ');
      card.bios = Object.fromEntries(['en','nl'].map(lang => [lang, people.map(person => version(person)[lang]).filter(Boolean).join('\n\n')]));
    }
    onChange();
    persist();
  }
  function render() {
    inner.replaceChildren();
    film.creditIds.forEach((id, index) => {
      const person = directory.find(person => person.id === id);
      if (!person) return;
      const personRow = el('div', 'fp-person');
      const heading = el('div', 'fp-person-heading');
      heading.append(el('strong', '', person.name));
      if (film.creditIds.length > 1) {
        for (const [amount, arrow] of [[-1,'↑'],[1,'↓']]) {
          const to = index + amount;
          const reorder = action(arrow, () => {
            [film.creditIds[index],film.creditIds[to]] = [film.creditIds[to],film.creditIds[index]];
            update();
            render();
          }, 'fp-icon-btn');
          reorder.setAttribute('aria-label', 'Move ' + person.name + (amount < 0 ? ' earlier' : ' later'));
          reorder.disabled = to < 0 || to >= film.creditIds.length;
          heading.append(reorder);
        }
      }
      heading.append(action('Remove credit', () => {
        film.creditIds.splice(index, 1);
        update();
        render();
      }, 'fp-quiet'));
      const grid = el('div', 'fp-field-grid');
      for (const [lang, name] of [['en','English'], ['nl','Dutch']]) {
        grid.append(field(name + ' biography', control(version(person)[lang], value => {
          version(person)[lang] = value;
          update();
        }, { multiline: true })));
      }
      personRow.append(heading, grid);
      inner.append(personRow);
    });
    const form = el('form', 'fp-director-form');
    const unused = directory.filter(person => !film.creditIds.includes(person.id));
    if (unused.length) {
      const picker = select('', [['','Choose a filmmaker'], ...unused.map(person => [person.id,person.name])], id => {
        if (!id) return;
        film.creditIds.push(id);
        update();
        render();
      });
      form.append(field('Add existing filmmaker', picker));
    }
    const name = control('', null, { placeholder: 'Filmmaker name', required: true });
    const add = el('button', 'fp-button', 'Add filmmaker');
    add.type = 'submit';
    form.append(field('New filmmaker', name), add);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const entered = name.value.trim();
      if (!entered) return;
      let person = directory.find(member => member.name.toLocaleLowerCase() === entered.toLocaleLowerCase());
      if (!person) {
        person = { id: 'director-' + crypto.randomUUID(), name: entered, biosByEdition: {} };
        directory.push(person);
      }
      if (!film.creditIds.includes(person.id)) film.creditIds.push(person.id);
      update();
      render();
    });
    inner.append(form);
  }
  render();
  group.append(inner);
  return group;
}

function overview(ctx) {
  const { film, state, persist } = ctx;
  const suggested = film.stage === 'Suggested';
  const layout = el('div', 'fp-overview');
  const details = section(suggested ? 'Suggestion' : 'Film details');
  const grid = el('div', 'fp-field-grid');
  const title = control(film.title, value => {
    const previous = film.title;
    film.title = value;
    if (film.copy[film.source].title === previous) film.copy[film.source].title = value;
    persist();
  }, { required: true });
  const editCredits = action(film.director || 'Add director credits', () => {
    if (more instanceof HTMLDetailsElement) more.open = true;
    directors.open = true;
    directors.scrollIntoView({block:'nearest'});
    directors.querySelector('summary').focus();
  }, 'fp-input fp-credit-link');
  const directors = directorEditor(ctx, () => { editCredits.textContent = film.director || 'Add director credits'; });
  const more = suggested ? section('Film details and screener', null, true) : details;
  grid.append(
    field('Working title', title),
    field('Director credits', editCredits),
    field('Assigned editor', select(film.owner, EDITORS.map(editor => [editor.id, editor.name]), value => {
      film.owner = value;
      persist();
    }))
  );
  if (suggested) {
    const handoff = action('Send for review', () => ctx.moveToStage('In review'), 'fp-button fp-button-ink fp-handoff');
    grid.append(handoff);
  }
  const sourceFields = suggested ? el('div', 'fp-field-grid') : grid;
  sourceFields.append(
    field('Source language', select(film.source, [['en', 'English'], ['nl', 'Dutch']], value => {
      film.source = value;
      persist();
    })),
    editableField('Country', film, 'country', ctx),
    editableField('Year', film, 'year', ctx),
    editableField('Runtime (minutes)', film, 'duration', ctx),
    editableField('Screener link', film, 'screener', ctx, { type: 'url', placeholder: 'https://' }),
    editableField('Viewing password', film, 'screenerPassword', ctx)
  );
  details.append(grid);

  if (suggested) more.append(sourceFields);
  more.append(directors);
  const local = el('details', 'fp-disclosure');
  local.append(el('summary', '', 'Localised credits and countries'));
  const localGrid = el('div', 'fp-field-grid');
  film.localized ??= {};
  for (const [key, name] of [['en', 'English'], ['nl', 'Dutch']]) {
    film.localized[key] ??= {};
    localGrid.append(
      editableField(name + ' director credit', film.localized[key], 'director', ctx, { placeholder: film.director || 'Use shared credit' }),
      editableField(name + ' country', film.localized[key], 'country', ctx, { placeholder: film.country || 'Use shared country' })
    );
  }
  local.append(localGrid);
  more.append(local);

  const reviews = reviewSection(ctx, suggested);
  if (film.stage === 'In review') layout.append(reviews, details);
  else {
    layout.append(details);
    if (suggested) layout.append(more);
    layout.append(reviews);
  }
  layout.append(contactsSection(ctx, suggested));
  const newest = Math.max(...state.films.map(record => Number(record.edition)), Number(state.edition));
  if (Number(film.edition) < newest) {
    const reuse = section('Returning film');
    const exists = state.films.some(record => record.workId === film.workId && Number(record.edition) === newest);
    const add = action(exists ? 'Already in ' + newest : 'Add to ' + newest + ' edition', () => {
      if (state.films.some(record => record.workId === film.workId && Number(record.edition) === newest)) return;
      state.films.push(newEditionFilm(film, newest, state.editor, state));
      add.disabled = true;
      add.textContent = 'Added to ' + newest;
      persist();
    });
    add.disabled = exists;
    reuse.append(add);
    layout.append(reuse);
  }
  return layout;
}

function reviewSection(ctx, collapsed) {
  const { film, state, persist } = ctx;
  film.reviews ??= {};
  const block = section('Selection reviews', null, collapsed);
  const box = el('div');
  function render() {
    box.replaceChildren();
    const mine = film.reviews[state.editor];
    const form = el('form', 'fp-review-form');
    const score = control(mine?.score, null, { type: 'number', required: true, placeholder: '1 to 5' });
    score.min = '1';
    score.max = '5';
    score.step = '0.01';
    const note = control(mine?.note, null, { placeholder: 'Optional viewing note' });
    const submit = el('button', 'fp-button fp-button-ink', mine ? 'Update review' : 'Save review');
    submit.type = 'submit';
    form.append(field('Your rating', score), field('Your note', note), submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      film.reviews[state.editor] = { score: Number(score.value), note: note.value.trim() };
      persist();
      render();
    });
    box.append(form);
    const peers = Object.entries(film.reviews).filter(([id]) => id !== state.editor);
    if (!mine) {
      box.append(el('p', 'fp-hint', 'Save your rating to see other reviews.'));
    } else if (peers.length) {
      const list = el('ul', 'fp-review-list');
      for (const [id, data] of peers) {
        const editor = EDITORS.find(person => person.id === id);
        const item = el('li');
        item.append(el('strong', '', editor?.name ?? 'Festival editor'), el('span', '', data.note), el('b', '', data.score + ' / 5'));
        list.append(item);
      }
      box.append(list);
    }
  }
  render();
  block.append(box);
  return block;
}

function contactsSection(ctx, collapsed) {
  const { film, persist } = ctx;
  film.contacts ??= [];
  const body = el('div', 'fp-contact-list');
  const add = action('+ Add contact', () => edit(-1));
  const block = section('Film contacts', add, collapsed);
  function edit(index) {
    body.querySelector('form')?.remove();
    const previous = film.contacts[index] ?? {};
    const form = el('form', 'fp-inline-form');
    const grid = el('div', 'fp-field-grid');
    const inputs = {};
    for (const [key, label, type] of [['name', 'Name', 'text'], ['role', 'Role', 'text'], ['email', 'Email', 'email'], ['phone', 'Phone (optional)', 'tel']]) {
      inputs[key] = control(previous[key], null, { type, required: key !== 'phone' });
      grid.append(field(label, inputs[key]));
    }
    const buttons = el('div', 'fp-actions');
    const save = el('button', 'fp-button fp-button-ink', 'Save contact');
    save.type = 'submit';
    buttons.append(save, action('Cancel', render));
    if (index >= 0) buttons.append(action('Remove contact', () => {
      film.contacts.splice(index, 1);
      persist();
      render();
    }, 'fp-quiet'));
    form.append(grid, buttons);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const contact = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()]));
      if (index < 0) film.contacts.push(contact);
      else film.contacts[index] = contact;
      persist();
      render();
    });
    body.append(form);
    inputs.name.focus();
  }
  function render() {
    body.replaceChildren();
    if (!film.contacts.length) body.append(el('p', 'fp-hint', 'No contacts added.'));
    film.contacts.forEach((contact, index) => {
      const row = el('div', 'fp-list-row');
      const info = el('div');
      info.append(el('strong', '', contact.name), el('small', '', [contact.role, contact.email, contact.phone].filter(Boolean).join(' · ')));
      row.append(info, action('Edit', () => edit(index), 'fp-quiet'));
      body.append(row);
    });
  }
  render();
  block.append(body);
  return block;
}

function screeningSection(ctx) {
  const { film, state, persist } = ctx;
  film.screenings ??= [];
  const block = section('Screenings');
  const area = el('div');
  function render() {
    area.replaceChildren();
    const blocks = state.blocks.filter(item => !item.edition || Number(item.edition) === Number(film.edition));
    const available = blocks.filter(item => !film.screenings.includes(item.id));
    const controls = el('div', 'fp-screen-controls');
    if (available.length) {
      const picker = select('', [['', 'Choose an existing showing'], ...available.map(item => [item.id, [item.title || 'Standalone showing', item.date, item.time].filter(Boolean).join(' · ')])]);
      picker.setAttribute('aria-label', 'Assign screening block');
      picker.addEventListener('change', () => {
        if (!picker.value) return;
        film.screenings.push(picker.value);
        persist();
        render();
      });
      controls.append(field('Assign screening block', picker));
    }
    controls.append(action('+ New showing', () => {
      const record = { id: 'screen-' + crypto.randomUUID(), edition: film.edition, title: '', venue: '', date: '', time: '', tickets: { en: '', nl: '' } };
      state.blocks.push(record);
      film.screenings.push(record.id);
      persist();
      render();
      const added = area.querySelector('[data-screen-id="' + record.id + '"]');
      const box = added?.querySelector('details');
      if (box) box.open = true;
      added?.querySelector('input')?.focus();
    }));
    area.append(controls);
    for (const id of film.screenings) {
      const record = state.blocks.find(item => item.id === id);
      if (!record) continue;
      record.tickets ??= { en: '', nl: '' };
      record.titles ??= { en: '', nl: '' };
      const row = el('div', 'fp-screen-row');
      row.dataset.screenId = id;
      const details = el('details', 'fp-disclosure');
      const summary = el('summary');
      const setHeading = () => {
        summary.textContent = [record.title || 'Standalone showing', record.date, record.time].filter(Boolean).join(' · ');
      };
      setHeading();
      const linked = state.films.filter(item => item.screenings?.includes(id)).length;
      const fields = el('div', 'fp-field-grid');
      const sharedCtx = { persist() { setHeading(); persist(); } };
      fields.append(
        editableField('Block name (optional)', record, 'title', sharedCtx),
        editableField('Venue', record, 'venue', sharedCtx),
        editableField('Date', record, 'date', sharedCtx, { type: 'date' }),
        editableField('Time', record, 'time', sharedCtx, { type: 'time' }),
        editableField('English block label', record.titles, 'en', sharedCtx, { placeholder: record.title || 'Use block name' }),
        editableField('Dutch block label', record.titles, 'nl', sharedCtx, { placeholder: record.title || 'Use block name' }),
        editableField('English ticket link', record.tickets, 'en', sharedCtx, { type: 'url' }),
        editableField('Dutch ticket link', record.tickets, 'nl', sharedCtx, { type: 'url' })
      );
      const detach = action('Remove showing from this film', () => {
        film.screenings = film.screenings.filter(screening => screening !== id);
        persist();
        render();
      }, 'fp-quiet');
      details.append(summary, fields);
      if (linked > 1) details.append(el('p', 'fp-hint', 'Changes to this showing apply to all ' + linked + ' linked films.'));
      details.append(detach);
      row.append(details);
      area.append(row);
    }
  }
  render();
  block.append(area);
  return block;
}

function stillsSection(ctx) {
  const { film, persist } = ctx;
  film.stills ??= [];
  const list = el('div', 'fp-stills');
  const library = el('div', 'fp-library');
  library.hidden = true;
  const add = action('+ Add sample still', () => {
    library.hidden = !library.hidden;
    add.setAttribute('aria-expanded', String(!library.hidden));
  });
  add.setAttribute('aria-expanded', 'false');
  const block = section('Film stills', add);
  let dragged = null;
  function move(from, to) {
    if (from === to || from < 0 || to < 0 || to >= film.stills.length) return;
    const [still] = film.stills.splice(from, 1);
    film.stills.splice(to, 0, still);
    persist();
    render();
  }
  function render() {
    list.replaceChildren();
    film.stills.forEach((still, index) => {
      const row = el('div', 'fp-still');
      const thumb = image(still.cover, 'Film still ' + (index + 1));
      thumb.draggable = true;
      thumb.title = 'Drag to reorder';
      thumb.addEventListener('dragstart', event => {
        dragged = index;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
      });
      thumb.addEventListener('dragend', () => { dragged = null; });
      row.addEventListener('dragover', event => { if (dragged !== null) event.preventDefault(); });
      row.addEventListener('drop', event => {
        event.preventDefault();
        if (dragged !== null) move(dragged, index);
        dragged = null;
      });
      const fields = el('div', 'fp-still-controls');
      const attrs = el('div', 'fp-still-top');
      attrs.append(el('b', 'fp-still-index', String(index + 1).padStart(2, '0')));
      const preferred = action(still.preferred ? 'Preferred' : 'Set preferred', () => {
        film.stills.forEach(item => { item.preferred = item === still; });
        film.cover = still.cover;
        persist();
        render();
      }, still.preferred ? 'fp-preferred is-selected' : 'fp-preferred');
      preferred.setAttribute('aria-pressed', String(Boolean(still.preferred)));
      attrs.append(preferred);
      const arrows = el('div', 'fp-still-arrows');
      const up = action('↑', () => move(index, index - 1), 'fp-icon-btn');
      up.setAttribute('aria-label', 'Move still ' + (index + 1) + ' earlier');
      up.disabled = index === 0;
      const down = action('↓', () => move(index, index + 1), 'fp-icon-btn');
      down.setAttribute('aria-label', 'Move still ' + (index + 1) + ' later');
      down.disabled = index === film.stills.length - 1;
      arrows.append(up, down);
      attrs.append(arrows);
      fields.append(attrs, editableField('Image credit', still, 'credit', ctx), editableField('Usage restrictions', still, 'restrictions', ctx));
      row.append(thumb, fields);
      list.append(row);
    });
    if (!film.stills.length) list.append(el('p', 'fp-hint', 'Choose a sample still to prepare this film.'));
  }
  for (let cover = 0; cover < 8; cover++) {
    const button = action('', () => {
      const preferred = !film.stills.length;
      film.stills.push({ cover, credit: '', restrictions: '', preferred });
      if (preferred) film.cover = cover;
      library.hidden = true;
      add.setAttribute('aria-expanded', 'false');
      persist();
      render();
    }, 'fp-library-thumb');
    button.append(image(cover, 'Sample still ' + (cover + 1)));
    library.append(button);
  }
  render();
  block.append(library, list);
  return block;
}

function screening(ctx) {
  const layout = el('div');
  const acquisition = section('Screening copy');
  acquisition.append(check('Film acquired', ctx.film.acquired, checked => {
    ctx.film.acquired = checked;
    ctx.persist();
  }));
  const exemptions = section('Programme checklist');
  const disclosure = el('details', 'fp-disclosure');
  disclosure.append(el('summary', '', 'Fields marked not applicable'));
  const options = el('div', 'fp-exemptions');
  const keys = {
    director: 'Director credit', country: 'Country', year: 'Production year', duration: 'Runtime',
    'en.title': 'English title', 'en.synopsis': 'English synopsis', 'en.description': 'English full description',
    'nl.title': 'Dutch title', 'nl.synopsis': 'Dutch synopsis', 'nl.description': 'Dutch full description',
    'bios.en': 'English biography', 'bios.nl': 'Dutch biography', 'screening.venue': 'Venue',
    'screening.date': 'Screening date', 'screening.time': 'Screening time',
    'tickets.en': 'English ticket link', 'tickets.nl': 'Dutch ticket link'
  };
  for (const [key, title] of Object.entries(keys)) {
    options.append(check(title, ctx.film.allowedMissing?.includes(key), checked => {
      const selected = new Set(ctx.film.allowedMissing ?? []);
      if (checked) selected.add(key);
      else selected.delete(key);
      ctx.film.allowedMissing = [...selected];
      ctx.persist();
    }));
  }
  disclosure.append(options);
  exemptions.append(disclosure);
  layout.append(acquisition, screeningSection(ctx), stillsSection(ctx), exemptions);
  return layout;
}

export function openFilm({ film, state, save, onClose, tab = 'Overview', autoplay = false }) {
  const opener = document.activeElement;
  const dialog = el('dialog', 'fp-dialog');
  const frame = el('div', 'fp-frame');
  dialog.setAttribute('aria-label', 'Film details');
  const bar = el('div', 'fp-bar');
  const back = action('←  Programme', close, 'fp-back');
  const dismiss = action('×', close, 'fp-close');
  dismiss.setAttribute('aria-label', 'Close film');
  bar.append(back, el('span', 'fp-edition', String(film.edition) + ' edition'), dismiss);
  const masthead = el('header', 'fp-masthead');
  const leading = el('div', 'fp-heading-copy');
  const heading = el('h2', '', film.title || 'Untitled film');
  const metadata = el('p', 'fp-metadata');
  const cover = el('img', 'fp-still-image fp-cover');
  cover.alt = '';
  leading.append(heading, metadata);
  masthead.append(leading, cover);
  const menu = el('div', 'fp-menu');
  const tabs = el('div', 'fp-tabs');
  tabs.setAttribute('aria-label', 'Film sections');
  const status = select(film.stage, STAGES, attemptStage);
  status.classList.add('fp-stage');
  status.setAttribute('aria-label', 'Film stage');
  menu.append(tabs, status);
  const alerts = el('div', 'fp-alerts');
  const content = el('div', 'fp-body');
  frame.append(bar, masthead, menu, alerts, content);
  dialog.append(frame);
  document.body.append(dialog);
  let currentTab = ['Overview', 'Writing', 'Screening'].find(item => item.toLowerCase() === String(tab).toLowerCase()) ?? 'Overview';
  let cleanupWriting = null;
  let closed = false;
  let requestedStage = '';
  let lastWarning = '';

  function updateMasthead() {
    heading.textContent = film.title || 'Untitled film';
    metadata.textContent = [film.director || 'Director pending', film.year, film.country].filter(Boolean).join(' · ');
    const still = filmCover(film);
    cover.hidden = still === null;
    if (still === null) cover.removeAttribute('src');
    else {
      const nextCover = new URL('./assets/still-' + still + '.webp', import.meta.url).href;
      if (cover.src !== nextCover) cover.src = nextCover;
    }
  }
  function persist() {
    updateMasthead();
    status.value = film.stage;
    if (requestedStage) renderGateNotice();
    save();
  }
  function clearGateNotice() {
    requestedStage = '';
    lastWarning = '';
    alerts.replaceChildren();
  }
  function renderGateNotice() {
    const issues = transitionIssues(film, requestedStage, state);
    const message = issues.length
      ? 'Before moving to ' + requestedStage + ', complete: ' + issues.join(', ') + '.'
      : 'All requirements for ' + requestedStage + ' are complete.';
    if (message === lastWarning) return;
    lastWarning = message;
    const notice = statusMessage(message, 'fp-warning');
    if (!issues.length) notice.append(' ', action('Move to ' + requestedStage, () => attemptStage(requestedStage), 'fp-quiet'));
    const dismissWarning = action('×', clearGateNotice, 'fp-alert-close');
    dismissWarning.setAttribute('aria-label', 'Dismiss stage requirements');
    alerts.replaceChildren(notice, dismissWarning);
  }
  function attemptStage(value) {
    const issues = transitionIssues(film, value, state);
    if (issues.length) {
      status.value = film.stage;
      requestedStage = value;
      renderGateNotice();
      return;
    }
    clearGateNotice();
    const previous = film.stage;
    film.stage = value;
    persist();
    if (previous !== value && currentTab === 'Overview') {
      render();
      if (previous === 'Suggested' && value === 'In review') {
        content.querySelector('.fp-review-form input')?.focus({preventScroll: true});
      }
    }
  }
  const buttons = new Map();
  function render() {
    cleanupWriting?.();
    cleanupWriting = null;
    content.replaceChildren();
    content.scrollTop = 0;
    content.dataset.section = currentTab.toLowerCase();
    for (const [name, button] of buttons) {
      const active = name === currentTab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    const ctx = { film, state, persist, moveToStage: attemptStage };
    if (currentTab === 'Writing') {
      const mount = el('div', 'fp-writing');
      mount.dataset.autoplay = String(autoplay);
      autoplay = false;
      content.append(mount);
      cleanupWriting = mountWriting(mount, film, state, persist);
    } else {
      content.append(currentTab === 'Overview' ? overview(ctx) : screening(ctx));
    }
  }
  for (const name of ['Overview', 'Writing', 'Screening']) {
    const button = action(name, () => {
      if (currentTab === name) return;
      currentTab = name;
      render();
    }, 'fp-tab');
    buttons.set(name, button);
    tabs.append(button);
  }
  function close() {
    if (closed) return;
    closed = true;
    cleanupWriting?.();
    if (dialog.open) dialog.close();
    dialog.remove();
    onClose?.();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', close);
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX >= box.right || event.clientY < box.top || event.clientY >= box.bottom) close();
  });
  updateMasthead();
  dialog.showModal();
  render();
  return close;
}
