import { EDITORS } from './data.js';

const languageNames = { en: 'English', nl: 'Dutch' };
const languages = ['en', 'nl'];
const additions = {
  en: ['Who decides what we see? ', ' The image stays with us a little longer.'],
  nl: ['Wie bepaalt wat we zien? ', ' Het beeld blijft nog even bij ons.'],
};
const estuaryAdditions = {
  en: ['The tide is out. ', ' At the edge of the mud, a church bell sounds.'],
  nl: ['Het is laagwater. ', ' Aan de rand van het slik klinkt een kerkklok.'],
};
const cursorColors = ['#9d482d', '#465bad'];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeButton(label, action) {
  const button = element('button', 'cw-button', label);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

function makeField(label, language, type, value) {
  const wrap = element('label', 'cw-field');
  const caption = element('span', 'cw-field-name', label);
  const shell = element('span', 'cw-shell');
  const input = element(type === 'title' ? 'input' : 'textarea', 'cw-input');
  input.setAttribute('aria-label', languageNames[language] + ' ' + label.toLowerCase());
  input.lang = language;
  input.value = value || '';
  input.spellcheck = true;
  input.placeholder = type === 'title' ? 'Film title' : 'Write in ' + languageNames[language] + '…';
  if (type !== 'title') input.rows = type === 'synopsis' ? 5 : 7;
  shell.append(input);
  wrap.append(caption, shell);
  return { wrap, shell, input };
}

function diffRange(before, after) {
  let start = 0;
  let oldEnd = before.length;
  let newEnd = after.length;
  while (start < oldEnd && start < newEnd && before[start] === after[start]) start++;
  while (oldEnd > start && newEnd > start && before[oldEnd - 1] === after[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  return { start, oldEnd, newEnd };
}

function adjustForLocalEdit(position, change) {
  if (position < change.start) return position;
  if (position >= change.oldEnd) return position + change.newEnd - change.oldEnd;
  return change.newEnd;
}

function createCursor(shell, person, index) {
  const caret = element('span', 'cw-caret');
  caret.style.setProperty('--cw-caret-color', cursorColors[index]);
  caret.setAttribute('aria-hidden', 'true');
  const tag = element('span', 'cw-caret-label', person.name.split(' ')[0]);
  caret.append(tag);
  caret.hidden = true;
  shell.append(caret);
  return caret;
}

function getSession(film, source, text) {
  film.coWritingDemo ??= {};
  if (!film.coWritingDemo[source]) {
    const scriptSet = film.workId === 'work-what-water-keeps' ? estuaryAdditions : additions;
    const scripts = scriptSet[source];
    film.coWritingDemo[source] = {
      spans: scripts.map((script, index) => {
        const position = index === 0 ? 0 : text.length;
        return { start: position, end: position, typed: 0, script };
      }),
    };
  }
  return film.coWritingDemo[source];
}

export function mountWriting(container, film, state, persist) {
  let cleanupView = () => {};
  let active = true;

  function open(autoplay) {
    cleanupView();
    container.replaceChildren();
    film.source = languages.includes(film.source) ? film.source : 'en';
    film.copy ??= {};
    for (const language of languages) film.copy[language] ??= { title: '', synopsis: '', description: '' };
    const source = film.source;
    const target = source === 'en' ? 'nl' : 'en';
    const people = EDITORS.filter(person => person.id !== state.editor).slice(0, 2);
    const section = element('section', 'cw-editor');
    section.setAttribute('aria-label', 'Bilingual programme editor');
    const bar = element('div', 'cw-toolbar');
    const headingGroup = element('div', 'cw-heading');
    headingGroup.append(element('h3', '', 'Programme copy'));
    const direction = element('label', 'cw-direction');
    direction.append(element('span', '', 'Source language'));
    const pick = element('select', 'cw-select');
    pick.setAttribute('aria-label', 'Source language');
    languages.forEach(language => pick.append(new Option(languageNames[language], language)));
    pick.value = source;
    direction.append(pick);
    headingGroup.append(direction);
    const controls = element('div', 'cw-controls');
    const toggle = makeButton('Simulate co-writing', onToggle);
    controls.append(toggle);
    bar.append(headingGroup, controls);

    const live = element('div', 'cw-session');
    const liveText = element('span', 'cw-session-text', 'Two simulated editors can join the source synopsis.');
    liveText.setAttribute('role', 'status');
    const participants = element('div', 'cw-participants');
    participants.setAttribute('aria-hidden', 'true');
    people.forEach((person, index) => {
      const badge = element('span', 'cw-avatar', person.initials);
      badge.style.setProperty('--cw-caret-color', cursorColors[index]);
      badge.title = person.name;
      participants.append(badge);
    });
    live.append(participants, liveText);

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
    const same = element('input');
    same.type = 'checkbox';
    same.checked = !!film.originalTitleSame;
    sameWrap.append(same, document.createTextNode('Use source title in both languages'));
    const foot = element('div', 'cw-foot');
    const revision = element('span', 'cw-revision');
    revision.setAttribute('role', 'status');
    foot.append(sameWrap, revision);
    section.append(bar, live, grid, foot);
    container.append(section);

    const synopsis = fields[source].synopsis.input;
    const shell = fields[source].synopsis.shell;
    const mirror = element('span', 'cw-mirror');
    mirror.setAttribute('aria-hidden', 'true');
    shell.append(mirror);
    const carets = people.map((person, index) => createCursor(shell, person, index));
    let session = film.coWritingDemo?.[source];
    let value = synopsis.value;
    let playing = false;
    let replay = false;
    let playbackOffsets = [0, 0];
    let timer;
    let hideTimer;
    let composing = false;
    let tickCount = 0;

    function completed() {
      return !!session && session.spans.every(span => span.typed >= span.script.length);
    }

    function updateControl(message) {
      if (playing) {
        toggle.textContent = 'Pause';
      } else if (replay) {
        toggle.textContent = 'Resume replay';
      } else if (completed()) {
        toggle.textContent = 'Replay cursors';
      } else if (session) {
        toggle.textContent = 'Resume co-writing';
      } else {
        toggle.textContent = 'Simulate co-writing';
      }
      live.classList.toggle('cw-live', playing);
      if (message) liveText.textContent = message;
    }

    function placeCarets() {
      if (!session) return;
      const height = synopsis.clientHeight;
      const width = synopsis.clientWidth;
      if (!width || !height) return;
      mirror.style.width = width + 'px';
      const origin = shell.getBoundingClientRect();
      session.spans.forEach((span, index) => {
        const caret = carets[index];
        if (!caret || !session || (!playing && !replay && !span.typed) || (index === 1 && tickCount < 3 && !span.typed)) return;
        const position = Math.max(0, Math.min(value.length, replay ? playbackOffsets[index] : span.end));
        const pin = element('span', 'cw-measure-pin', '\u200b');
        mirror.replaceChildren(document.createTextNode(value.slice(0, position)), pin, document.createTextNode(value.slice(position)));
        const box = pin.getBoundingClientRect();
        const x = box.left - origin.left - synopsis.scrollLeft;
        const y = box.top - origin.top - synopsis.scrollTop;
        caret.hidden = y < -2 || y >= height - 4 || x < 0 || x > width;
        caret.style.left = Math.max(2, Math.min(width - 3, x)) + 'px';
        caret.style.top = Math.max(1, Math.min(height - 8, y)) + 'px';
        caret.classList.toggle('cw-flip', x > width - 60);
      });
    }

    function sourceChanged() {
      if (film.stage === 'Translated' || film.stage === 'Prepared') {
        film.stage = 'Written';
        revision.textContent = 'Source changed. Translation needs review.';
      }
    }

    function syncSource(nextValue) {
      value = nextValue;
      film.copy[source].synopsis = nextValue;
      sourceChanged();
    }

    function insert(span, author, text) {
      const position = Math.max(0, Math.min(value.length, span.end));
      const start = synopsis.selectionStart;
      const end = synopsis.selectionEnd;
      const direction = synopsis.selectionDirection;
      const scroll = synopsis.scrollTop;
      synopsis.setRangeText(text, position, position, 'preserve');
      const shift = offset => offset > position ? offset + text.length : offset;
      synopsis.setSelectionRange(shift(start), shift(end), direction);
      synopsis.scrollTop = scroll;
      session.spans.forEach((other, index) => {
        if (index === author) return;
        const move = offset => offset > position || (offset === position && author === 0) ? offset + text.length : offset;
        other.start = move(other.start);
        other.end = move(other.end);
      });
      span.end = position + text.length;
      span.typed += text.length;
      syncSource(synopsis.value);
    }

    function stopTimers() {
      window.clearTimeout(timer);
      window.clearTimeout(hideTimer);
    }

    function step() {
      if (!active || !playing) return;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!composing && !document.hidden) {
        tickCount++;
        const chunk = reducedMotion ? 8 : 1;
        session.spans.forEach((span, index) => {
          if (index === 1 && tickCount < 5) return;
          if (replay) {
            playbackOffsets[index] = Math.min(span.end, playbackOffsets[index] + chunk);
          } else if (span.typed < span.script.length) {
            insert(span, index, span.script.slice(span.typed, span.typed + chunk));
          }
        });
        if (!replay) persist();
        placeCarets();
        const finished = replay ? session.spans.every((span, index) => playbackOffsets[index] >= span.end) : completed();
        if (finished) {
          playing = false;
          const wasReplay = replay;
          replay = false;
          updateControl(wasReplay ? 'Cursor replay finished.' : 'Co-writing finished. Edits saved on this device.');
          hideTimer = window.setTimeout(() => carets.forEach(caret => { caret.hidden = true; }), 1400);
          return;
        }
      }
      timer = window.setTimeout(step, reducedMotion ? 155 : 235);
    }

    function onToggle() {
      stopTimers();
      if (playing) {
        playing = false;
        updateControl(replay ? 'Cursor replay paused.' : 'Co-writing paused. You can keep editing.');
        return;
      }
      if (!session) session = getSession(film, source, value);
      if (completed() && !replay) {
        replay = true;
        playbackOffsets = session.spans.map(span => span.start);
      }
      playing = true;
      const names = people.map(person => person.name.split(' ')[0]).join(' & ');
      updateControl(replay ? 'Simulation · Replaying ' + names + '’s cursors.' : 'Simulation · ' + names + ' are editing the ' + languageNames[source] + ' synopsis.');
      step();
    }

    for (const language of [source, target]) {
      for (const [type, field] of Object.entries(fields[language])) {
        field.input.addEventListener('input', () => {
          const next = field.input.value;
          if (language === source && type === 'synopsis') {
            if (session) {
              const change = diffRange(value, next);
              session.spans.forEach(span => {
                span.start = adjustForLocalEdit(span.start, change);
                span.end = adjustForLocalEdit(span.end, change);
              });
              playbackOffsets = playbackOffsets.map(position => adjustForLocalEdit(position, change));
            }
            syncSource(next);
            if (playing || replay) placeCarets();
          } else {
            film.copy[language][type] = next;
          }
          if (type === 'title' && language === source && same.checked) {
            film.copy[target].title = next;
            fields[target].title.input.value = next;
          } else if (type === 'title' && language === target && next !== fields[source].title.input.value) {
            same.checked = false;
            film.originalTitleSame = false;
          }
          persist();
        });
      }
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
    synopsis.addEventListener('compositionstart', () => { composing = true; });
    synopsis.addEventListener('compositionend', () => { composing = false; });
    const refreshCarets = () => { if (playing || replay) placeCarets(); };
    synopsis.addEventListener('scroll', refreshCarets);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(refreshCarets) : null;
    observer?.observe(synopsis);
    updateControl(completed() ? 'Simulated co-writes saved. Replay the cursors or keep editing.' : session ? 'Previous co-writing session paused.' : '');
    cleanupView = () => {
      playing = false;
      stopTimers();
      observer?.disconnect();
      section.remove();
    };
    if (autoplay) onToggle();
  }

  open(container.dataset.autoplay === 'true');
  return () => {
    active = false;
    cleanupView();
  };
}
