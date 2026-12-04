import { mountFieldSession } from './field-session.js';

const languageNames = { en: 'English', nl: 'Dutch' };

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeField(label, language, type, value) {
  const wrap = element('label', 'cw-field');
  const heading = element('span', 'cw-field-heading');
  heading.append(element('span', 'cw-field-name', label));
  const presence = element('span', 'cw-presence');
  presence.hidden = true;
  heading.append(presence);
  const shell = element('span', 'cw-shell');
  const input = element(type === 'title' ? 'input' : 'textarea', 'cw-input');
  input.setAttribute('aria-label', languageNames[language] + ' ' + label.toLowerCase());
  input.lang = language;
  input.value = value || '';
  input.spellcheck = true;
  input.placeholder = type === 'title' ? 'Film title' : 'Write in ' + languageNames[language] + '…';
  if (type !== 'title') input.rows = type === 'synopsis' ? 5 : 7;
  shell.append(input);
  wrap.append(heading, shell);
  return { language, type, label, wrap, shell, input, presence };
}

// Old demo sessions recorded the exact range of each machine-typed fragment.
// Keep a fragment if a visitor has changed it or its position is ambiguous.
function retireOldSession(film) {
  if (!film.coWritingDemo) return false;
  for (const [language, session] of Object.entries(film.coWritingDemo)) {
    const copy = film.copy?.[language];
    if (!copy || !Array.isArray(session?.spans)) continue;
    const spans = [...session.spans].sort((a, b) => b.start - a.start);
    for (const { start, end, script, typed } of spans) {
      if (!Number.isInteger(start) || start < 0 || !Number.isInteger(end) || end <= start ||
          typeof script !== 'string' || end - start !== typed) continue;
      if (copy.synopsis?.slice(start, end) === script.slice(0, typed)) {
        copy.synopsis = copy.synopsis.slice(0, start) + copy.synopsis.slice(end);
      }
    }
  }
  delete film.coWritingDemo;
  return true;
}

export function mountWriting(container, film, state, persist) {
  let stopSession = () => {};
  if (retireOldSession(film)) persist();

  function open(autoplay) {
    stopSession();
    container.replaceChildren();
    film.source = film.source === 'nl' ? 'nl' : 'en';
    film.copy ??= {};
    for (const language of ['en', 'nl']) film.copy[language] ??= { title: '', synopsis: '', description: '' };
    const source = film.source;
    const target = source === 'en' ? 'nl' : 'en';
    const section = element('section', 'cw-editor');
    section.setAttribute('aria-label', 'Bilingual programme editor');
    const bar = element('div', 'cw-toolbar');
    const headingGroup = element('div', 'cw-heading');
    headingGroup.append(element('h3', '', 'Programme copy'));
    const direction = element('label', 'cw-direction');
    direction.append(element('span', '', 'Source language'));
    const pick = element('select', 'cw-select');
    pick.setAttribute('aria-label', 'Source language');
    for (const [code, name] of Object.entries(languageNames)) pick.append(new Option(name, code));
    pick.value = source;
    direction.append(pick);
    headingGroup.append(direction);
    const controls = element('div', 'cw-controls');
    const toggle = element('button', 'cw-button', 'Simulate co-writing');
    toggle.type = 'button';
    controls.append(toggle);
    bar.append(headingGroup, controls);
    const live = element('div', 'cw-session');
    const status = element('span', 'cw-session-text');
    status.setAttribute('role', 'status');
    live.append(status);

    const grid = element('div', 'cw-grid');
    const fields = {};
    for (const language of [source, target]) {
      const column = element('section', 'cw-language');
      const band = element('div', 'cw-language-head');
      band.append(element('h4', '', languageNames[language]), element('span', 'cw-role', language === source ? 'Source' : 'Translation'));
      column.append(band);
      fields[language] = {};
      for (const [type, label] of [['title', 'Title'], ['synopsis', 'Synopsis'], ['description', 'Full description']]) {
        const field = makeField(label, language, type, film.copy[language][type]);
        fields[language][type] = field;
        column.append(field.wrap);
      }
      grid.append(column);
    }
    const sameWrap = element('label', 'cw-same');
    const same = element('input', '');
    same.type = 'checkbox';
    same.checked = !!film.originalTitleSame;
    sameWrap.append(same, document.createTextNode('Use source title in both languages'));
    const foot = element('div', 'cw-foot');
    const revision = element('span', 'cw-revision');
    revision.setAttribute('role', 'status');
    foot.append(sameWrap, revision);
    section.append(bar, live, grid, foot);
    container.append(section);

    function sourceChanged() {
      if (film.stage === 'Translated' || film.stage === 'Prepared') {
        film.stage = 'Written';
        revision.textContent = 'Source changed. Translation needs review.';
      }
    }

    function saveField(field) {
      const { language, type, input } = field;
      film.copy[language][type] = input.value;
      if (language === source && type === 'synopsis') sourceChanged();
      if (type === 'title' && language === source && same.checked) {
        film.copy[target].title = input.value;
        fields[target].title.input.value = input.value;
      } else if (type === 'title' && language === target && input.value !== fields[source].title.input.value) {
        same.checked = false;
        film.originalTitleSame = false;
      }
      persist();
    }

    for (const group of Object.values(fields)) {
      for (const field of Object.values(group)) field.input.addEventListener('input', () => saveField(field));
    }
    same.addEventListener('change', () => {
      film.originalTitleSame = same.checked;
      if (same.checked) {
        film.copy[target].title = fields[source].title.input.value;
        fields[target].title.input.value = film.copy[target].title;
      }
      persist();
    });
    pick.addEventListener('change', () => {
      film.source = pick.value;
      sourceChanged();
      persist();
      open(false);
      container.querySelector('.cw-select').focus({ preventScroll: true });
    });
    stopSession = mountFieldSession({ film, editor: state.editor, fields, toggle, live, status, saveField, persist, autoplay });
  }

  open(container.dataset.autoplay === 'true');
  return () => {
    stopSession();
    container.replaceChildren();
  };
}
