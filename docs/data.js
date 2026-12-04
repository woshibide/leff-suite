export const STAGES = [
  'Suggested', 'In review', 'Shortlisted', 'Selected', 'Written', 'Translated', 'Prepared', 'Passed',
];

export const EDITORS = [
  { id: 'ines', name: 'Inès Vale', initials: 'IV', color: '#d8c1e6' },
  { id: 'remy', name: 'Remy Bos', initials: 'RB', color: '#a8cfbc' },
  { id: 'lena', name: 'Lena Voort', initials: 'LV', color: '#ecc2a5' },
  { id: 'noor', name: 'Noor Nomar', initials: 'NN', color: '#a8c6de' },
];

export function isSelected(stage) {
  return ['Selected', 'Written', 'Translated', 'Prepared'].includes(stage);
}

function uid() {
  return globalThis.crypto?.randomUUID?.() || 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

function blankCopy() {
  return { title: '', synopsis: '', description: '' };
}

export function newFilm(title, owner, edition) {
  const id = uid();
  return {
    id: 'card-' + id, workId: 'film-' + id, edition: Number(edition), title: String(title).trim(),
    director: '', country: '', year: '', duration: '', source: 'en', owner: owner || EDITORS[0].id,
    stage: 'Suggested', cover: 0, copy: { en: { ...blankCopy(), title: String(title).trim() }, nl: blankCopy() },
    contacts: [], creditIds: [], reviews: {}, stills: [], acquired: false, screenings: [], bios: { en: '', nl: '' },
    screener: '', allowedMissing: [], originalTitleSame: false,
  };
}

export function filmmakerBio(person, edition) {
  const versions = person?.biosByEdition || {};
  if (versions[edition]) return versions[edition];
  const earlier = Object.keys(versions).map(Number).filter(year => year < Number(edition)).sort((a, b) => b - a);
  return versions[earlier[0]] || { en: '', nl: '' };
}

export function newEditionFilm(film, edition, owner, state) {
  const copy = structuredClone(film);
  for (const person of state?.filmmakers || []) {
    if (film.creditIds?.includes(person.id) && !person.biosByEdition[edition]) {
      person.biosByEdition[edition] = { ...filmmakerBio(person, edition) };
    }
  }
  return {
    ...copy, id: 'card-' + uid(), edition: Number(edition), owner: owner || EDITORS[0].id,
    stage: 'Suggested', reviews: {}, acquired: false, screenings: [], allowedMissing: [],
  };
}

function present(value) {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

export function transitionIssues(film, stage, state) {
  const stageWithCopy = ['Written', 'Translated', 'Prepared'].includes(stage);
  if (!stageWithCopy) return [];
  const issues = [];
  const allowed = new Set(film.allowedMissing || []);
  const need = (value, key, label) => {
    if (!present(value) && !allowed.has(key)) issues.push(label);
  };
  const source = film.source === 'nl' ? 'nl' : 'en';
  const target = source === 'nl' ? 'en' : 'nl';
  const language = code => code === 'en' ? 'English' : 'Dutch';
  const copy = film.copy || {};
  for (const [key, label] of Object.entries({ director: 'Director credit', country: 'Country', year: 'Production year', duration: 'Runtime' })) {
    need(film[key], key, label);
  }
  const checkCopy = (code, isSource) => {
    const text = copy[code] || {};
    const title = text.title || (isSource ? film.title : film.originalTitleSame && (copy[source]?.title || film.title));
    need(title, code + '.title', language(code) + ' title');
    need(text.synopsis, code + '.synopsis', language(code) + ' synopsis');
    need(text.description, code + '.description', language(code) + ' full description');
  };
  checkCopy(source, true);
  if (stage === 'Written') return issues;
  checkCopy(target, false);
  if (stage === 'Translated') return issues;
  if (!film.acquired) issues.push('Film acquired confirmation');
  if (!film.stills?.length) issues.push('At least one film still');
  else if (film.stills.some(still => !present(still.credit))) issues.push('Credit for each still');
  if (film.creditIds?.length && state.filmmakers) {
    for (const id of film.creditIds) {
      const person = state.filmmakers.find(entry => entry.id === id);
      if (!person) {
        issues.push('Valid filmmaker credit');
        continue;
      }
      const bio = filmmakerBio(person, film.edition);
      for (const code of ['en', 'nl']) need(bio[code], 'bios.' + code, language(code) + ' biography for ' + person.name);
    }
  } else {
    need(film.bios?.en, 'bios.en', 'English filmmaker biography');
    need(film.bios?.nl, 'bios.nl', 'Dutch filmmaker biography');
  }
  if (!film.screenings?.length) issues.push('At least one screening');
  for (const id of film.screenings || []) {
    const showing = state.blocks.find(block => block.id === id);
    if (!showing) {
      issues.push('A valid screening');
      continue;
    }
    for (const [key, label] of Object.entries({ venue: 'venue', date: 'date', time: 'time' })) {
      need(showing[key], 'screening.' + key, (showing.title || 'Screening') + ' ' + label);
    }
    for (const code of ['en', 'nl']) {
      need(showing.tickets?.[code], 'tickets.' + code, (showing.title || 'Screening') + ' ' + language(code) + ' ticket link');
    }
  }
  return [...new Set(issues)];
}

function block(id, edition, title, venue, day, time) {
  return {
    id, edition, title, venue, date: edition + '-09-' + day, time,
    tickets: { en: 'https://tickets.example.com/en/' + id, nl: 'https://tickets.example.com/nl/' + id },
  };
}

function contact(name, role, slug) {
  return { name, role, email: slug + '@example.com', phone: '' };
}

// Repeated works in the archive intentionally share work IDs across editions.
const films = [
  ['A Map of the Tide', 'Mara Veld', 'Netherlands', 18, 0, 'Suggested',
    'At each low tide, a cartographer walks the coast with a microphone.'],
  ['Concrete Hours', 'Eli Merin', 'Belgium', 26, 1, 'Suggested',
    'Sunlight crosses the empty stairwells of an unfinished library.'],
  ['All the Reeds Answer', 'Ada Kroon', 'Netherlands', 12, 2, 'Suggested',
    'A reed cutter works between two calendars, one for birds and one for machinery.'],
  ['Windows After Dark', 'Sami Erven', 'France', 31, 3, 'In review',
    'Lit windows form a quiet clock above a late-night bus route.'],
  ['The Second Chimney', 'Juno Leen', 'Germany', 22, 4, 'In review',
    'An abandoned factory keeps its town on the map decades after the last shift.'],
  ['Quarry Choir', 'Nika Marel', 'Austria', 17, 5, 'In review',
    'A quarry sounds different at every elevation.'],
  ['Rooms for Listening', 'Ira Senne', 'Belgium', 29, 6, 'Shortlisted',
    'An apartment is measured in echoes by three former inhabitants.'],
  ['Tracks Without Trains', 'Mika Vern', 'Denmark', 16, 7, 'Shortlisted',
    'An abandoned branch line becomes a field guide to walking slowly.'],
  ['Two Notes for a Pier', 'Mara Veld', 'Netherlands', 21, 0, 'Selected',
    'Two siblings keep a diary at opposite ends of a wooden pier.'],
  ['House of Intervals', 'Eli Merin', 'Belgium', 23, 1, 'Selected',
    'A tower block is mapped through pauses in daily sound.'],
  ['What Water Keeps', 'Ada Kroon', 'Netherlands', 24, 0, 'Written',
    'Along an estuary, a field recorder listens for a village erased from the map.'],
  ['Light on the Landing', 'Ira Senne', 'Belgium', 19, 6, 'Written',
    'The door of a stairwell opens briefly onto five different decades.'],
  ['A Minor Weather', 'Nika Marel', 'Austria', 15, 5, 'Translated',
    'Cloud shadows cross a mountain whose local name has changed four times.'],
  ['Borrowed Platform', 'Mika Vern', 'Denmark', 25, 7, 'Prepared',
    'An old station becomes a meeting place for stories with divergent timetables.'],
  ['The Last Relay', 'Juno Leen', 'Germany', 14, 4, 'Passed',
    'Two obsolete radio masts continue to face each other across a valley.'],
];

const writtenTexts = {
  'what-water-keeps': {
    en: ['What Water Keeps', 'Along an estuary, a field recorder listens for a vanished village.', ''],
    nl: ['Wat het water bewaart',
      'Langs een riviermonding zoekt een geluidsmaker naar een dorp dat van de kaart is verdwenen.',
      'Bij ieder laagwater keert ze terug met een microfoon en een handgetekende kaart. Stemmen, voetstappen en getijden vormen samen een portret van een plek die alleen in het geheugen nog bestaat.'],
  },
  'light-on-the-landing': {
    en: ['Light on the Landing', 'The door of a stairwell opens briefly onto five different decades.',
      'Family recordings and the shifting light on a landing leave traces of the people who have climbed these stairs.'],
    nl: ['Licht op de overloop', '', ''],
  },
  'a-minor-weather': {
    en: ['A Minor Weather', 'Cloud shadows cross a mountain whose local name has changed four times.',
      'Field notes and photographs drift between four names for the same ridge as the clouds move across its surface.'],
    nl: ['Een klein weer', 'Wolkenschaduwen trekken over een berg die al vier namen heeft gehad.',
      'Veldnotities en foto’s bewegen tussen vier namen voor dezelfde bergkam, terwijl wolken langs de helling schuiven.'],
  },
  'borrowed-platform': {
    en: ['Borrowed Platform', 'An old station becomes a meeting place for stories with divergent timetables.',
      'Passengers revisit a station where no trains stop, bringing scraps of paper, recorded announcements and stories of missed departures.'],
    nl: ['Geleend perron', 'Een oud station brengt verhalen met verschillende dienstregelingen samen.',
      'Reizigers keren terug naar een station waar geen trein meer stopt, met papiersnippers, omroepberichten en verhalen over gemiste vertrekken.'],
  },
};

function slugify(title) {
  return title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replace(/-$/, '');
}

function makeFixture(row, index, edition = 2027) {
  const [title, director, country, duration, cover, stage, synopsis] = row;
  const slug = slugify(title);
  const film = newFilm(title, EDITORS[index % EDITORS.length].id, edition);
  Object.assign(film, {
    id: 'card-' + edition + '-' + slug, workId: 'work-' + slug, cover, stage, director, country,
    duration, year: Math.min(edition, 2026) - index % 3, screener: 'https://screeners.example.com/' + slug,
    source: slug === 'what-water-keeps' ? 'nl' : 'en',
    contacts: [contact(director, 'Director', slugify(director))],
    stills: [{ cover, credit: director, preferred: true }],
    bios: { en: director + ' makes films from local archives and field recordings.', nl: director + ' maakt films met lokale archieven en veldopnamen.' },
  });
  if (index === 8 || index === 14) film.contacts.push(contact('Elin Vos', 'Distributor', 'elin.vos'));
  film.copy.en.synopsis = synopsis;
  for (const [lang, entry] of Object.entries(writtenTexts[slug] || {})) {
    film.copy[lang] = { title: entry[0], synopsis: entry[1], description: entry[2] };
  }
  if (stage !== 'Suggested') {
    const reviewer = EDITORS[(index + 1) % EDITORS.length];
    film.reviews[reviewer.id] = { score: [4.25, 3.75, 4.5][index % 3], note: 'Bring this film to the next selection meeting.' };
  }
  if (stage === 'Prepared') {
    film.acquired = true;
    film.screenings = ['after-hours-' + edition];
    film.stills.push({ cover: 3, credit: director, preferred: false });
  }
  return film;
}

function historicalEntry(film, edition, stage) {
  const item = structuredClone(film);
  Object.assign(item, {
    id: 'card-' + edition + '-' + item.workId.slice(5), edition, stage, reviews: {}, acquired: false,
    screenings: ['after-hours-' + edition], stills: [], year: Math.min(item.year, edition),
  });
  return item;
}

export function createState() {
  const current = films.map((row, index) => makeFixture(row, index));
  const archive = [
    historicalEntry(current[8], 2025, 'Selected'),
    historicalEntry(makeFixture(['Inventory of Rain', 'Lio Vosset', 'Belgium', 20, 6, 'Selected',
      'A stack of field notebooks describes the same rainy street over twenty years.'], 5), 2025, 'Selected'),
    historicalEntry(current[0], 2026, 'Selected'), historicalEntry(current[12], 2026, 'Selected'),
  ];
  const cards = [...current, ...archive];
  const people = new Map();
  for (const film of cards) {
    const names = film.workId === 'work-house-of-intervals' ? [film.director, 'Mara Veld'] : [film.director];
    film.creditIds = names.map(name => {
      const id = 'person-' + slugify(name);
      if (!people.has(id)) people.set(id, { id, name, biosByEdition: {} });
      const person = people.get(id);
      person.biosByEdition[film.edition] ??= {
        en: name + ' makes films from local archives and field recordings.',
        nl: name + ' maakt films met lokale archieven en veldopnamen.',
      };
      return id;
    });
    if (names.length > 1) {
      film.director = names.join(', ');
      film.contacts.push(contact(names[1], 'Co-director', slugify(names[1])));
      film.contacts[0].role = 'Co-director';
    }
  }
  return {
    edition: 2027, editor: EDITORS[0].id, films: cards, filmmakers: [...people.values()], presets: [],
    blocks: [
      block('after-hours-2027', 2027, 'After Hours', 'Studio Lantern', '18', '20:15'),
      block('river-notes-2027', 2027, 'River Notes', 'Screen Two', '19', '14:00'),
      block('after-hours-2026', 2026, 'Listening Room', 'Studio Lantern', '20', '18:00'),
      block('after-hours-2025', 2025, 'Slow Motion', 'Screen Two', '19', '19:30'),
    ],
  };
}
