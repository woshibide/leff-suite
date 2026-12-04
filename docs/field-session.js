import { EDITORS } from './data.js';

const names = { nl: 'Dutch', en: 'English' };
const colors = ['#91462d', '#465bad'];

// Prepared editorial changes for the walkthrough film.
const waterDraft = {
  nl: {
    synopsis: 'Bij laagwater neemt ze het geluid op tussen de oude funderingen.',
    description: 'Bij ieder laagwater keert ze terug met een microfoon en een handgetekende kaart. Stemmen, voetstappen en getijden vormen samen een portret van een plek die alleen in het geheugen nog bestaat.',
  },
  en: {
    synopsis: 'At low tide, she records the sounds around the old foundations.',
    description: 'At each low tide, she returns with a microphone and a hand-drawn map. Voices, footsteps and tides form a portrait of a place that survives only in memory.',
  },
};

function previewDraft(text) {
  // Rehearse the last few words of an existing field without changing its saved text.
  const words = text.match(/\S+\s*/gu) || [];
  const ending = words.slice(-18).join('');
  return { base: text.slice(0, text.length - ending.length), ending, offset: 0 };
}

function fieldsForSession(film, fields) {
  const source = fields[film.source];
  const target = fields[film.source === 'en' ? 'nl' : 'en'];
  if (film.workId === 'work-what-water-keeps') return [source.synopsis, target.description];
  return [source.synopsis, target.description, source.description, target.synopsis, target.title, source.title]
    .filter(field => field.input.value.trim())
    .slice(0, 2);
}

function draftForField(film, field, replay) {
  const text = field.input.value;
  const key = field.language + '.' + field.type;
  if (!replay && film.workId === 'work-what-water-keeps') {
    const records = film.simulatedFields ??= {};
    const previous = records[key];
    if (previous) {
      const expected = previous.base + previous.ending.slice(0, previous.offset);
      if (!previous.taken && previous.offset < previous.ending.length && text === expected) {
        return { draft: previous, writes: true };
      }
    } else {
      const line = waterDraft[field.language][field.type];
      const canAdd = field.type === 'synopsis' ? !text.includes(line) : !text.trim();
      if (canAdd) {
        const ending = text && !/\s$/u.test(text) ? ' ' + line : line;
        records[key] = { base: text, ending, offset: 0 };
        return { draft: records[key], writes: true };
      }
    }
  }
  return { draft: previewDraft(text), writes: false };
}

export function mountFieldSession({ film, editor, fields, toggle, live, status, saveField, persist, autoplay }) {
  const people = EDITORS.filter(person => person.id !== editor).slice(0, 2);
  let tracks = [];
  let phase = 'idle';
  let timer;
  let replay = false;

  function showPresence(track, activity) {
    track.field.presence.textContent = activity === 'yours' ? 'You' : track.name + ' · ' + activity;
    track.field.presence.hidden = false;
    track.field.wrap.classList.toggle('cw-editing', activity === 'editing');
  }

  function finish() {
    clearTimeout(timer);
    phase = 'done';
    toggle.textContent = 'Replay edits';
    live.classList.remove('cw-live');
    status.textContent = 'Simulation finished. Your draft is saved in this browser.';
  }

  function takeOver(track) {
    if (track.done || !['playing', 'paused'].includes(phase)) return;
    track.done = true;
    track.preview?.remove();
    if (track.writes) {
      track.draft.taken = true;
      persist();
    }
    showPresence(track, 'yours');
    if (tracks.every(item => item.done)) finish();
  }

  function clearTracks() {
    for (const track of tracks) {
      track.field.input.removeEventListener('focus', track.claim);
      track.field.input.removeEventListener('beforeinput', track.claim);
      track.preview?.remove();
      track.field.presence.hidden = true;
      track.field.wrap.classList.remove('cw-editing');
    }
    tracks = [];
  }

  function makeTrack(field, index) {
    const { draft, writes } = draftForField(film, field, replay);
    const name = people[index].name.split(' ')[0];
    const track = { field, name, draft, writes, done: false };
    field.wrap.style.setProperty('--cw-color', colors[index]);
    if (!writes) {
      const preview = document.createElement('span');
      preview.className = 'cw-preview';
      preview.setAttribute('aria-hidden', 'true');
      preview.textContent = draft.base;
      field.shell.append(preview);
      track.preview = preview;
    }
    track.claim = () => takeOver(track);
    field.input.addEventListener('focus', track.claim);
    field.input.addEventListener('beforeinput', track.claim);
    return track;
  }

  function tick() {
    if (phase !== 'playing') return;
    if (!document.hidden) {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      for (const track of tracks) {
        if (track.done) continue;
        if (document.activeElement === track.field.input) {
          takeOver(track);
          continue;
        }
        const { draft, field } = track;
        const rest = draft.ending.slice(draft.offset);
        const next = reduced ? rest : rest.match(/^\s*\S+\s*/u)?.[0] || rest;
        draft.offset += next.length;
        const text = draft.base + draft.ending.slice(0, draft.offset);
        if (track.writes) {
          field.input.value = text;
          saveField(field);
        } else {
          track.preview.textContent = text;
        }
        if (draft.offset === draft.ending.length) {
          track.done = true;
          track.preview?.remove();
          showPresence(track, 'done');
        }
      }
    }
    if (tracks.every(track => track.done)) finish();
    else timer = setTimeout(tick, 425);
  }

  function play() {
    if (phase === 'playing') {
      clearTimeout(timer);
      phase = 'paused';
      toggle.textContent = 'Resume';
      live.classList.remove('cw-live');
      for (const track of tracks.filter(item => !item.done)) showPresence(track, 'paused');
      status.textContent = 'Simulation paused. You can still edit any field.';
      return;
    }
    if (phase !== 'paused') {
      const selected = fieldsForSession(film, fields);
      if (selected.length < 2) {
        status.textContent = 'Add copy in two separate fields to preview a session on this film.';
        return;
      }
      replay = phase === 'done';
      clearTracks();
      tracks = selected.map(makeTrack);
    }
    phase = 'playing';
    toggle.textContent = 'Pause';
    live.classList.add('cw-live');
    for (const track of tracks.filter(item => !item.done)) showPresence(track, 'editing');
    const assignments = tracks.filter(track => !track.done).map(({ name, field }) =>
      name + ' is editing the ' + names[field.language] + ' ' + field.label.toLowerCase());
    status.textContent = 'Simulation · ' + assignments.join('. ') + '.';
    timer = setTimeout(tick, 350);
  }

  status.textContent = 'Two simulated editors work in separate fields. Click a field to take over.';
  toggle.addEventListener('click', play);
  if (autoplay) play();
  return () => {
    phase = 'closed';
    clearTimeout(timer);
    clearTracks();
    toggle.removeEventListener('click', play);
  };
}
