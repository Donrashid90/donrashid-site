// Match punctuation and spacing variants such as “8 bit”, “8-bit” and “8bit”.
const key = value => value.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

// Keep the original spelling for display. Only the query accepts common variants.
function searchWords(query) {
  return query.replace(/\bdon\s*rashid\b/gi, ' ').replace(/\band\b/gi, ' ')
    .replace(/\bfive(?=[\s-]*stars?\b)/gi, '5')
    .trim().split(/\s+/).map(key).filter(Boolean)
    .map(word => word.replace(/cheese$/, 'cheeze'));
}

const youtube = 'https://www.youtube.com/watch?v=';
function musicVideo(title, id) {
  return [title, youtube + id, id, 'Video', title + ' | West Coast G-Funk'];
}

// Featured releases are linked outside the album and EP tracklists.
export const featured = [
  musicVideo('5 STARS IN A ’64', 'Hlk8WS-kBas'),
  musicVideo('SCARFACE', 'Y8a1xVIuwHo'),
  musicVideo('NEON TOWN', 'w3ZsqvG6zwM'),
  ['Lowrider', '/tracks/lowrider/#watch', 'lYDPsgbOppM', 'Video'],
  ['Westcoast', '/tracks/westcoast/#westcoast', '10io40izET8', 'Single', 'WESTCOAST — G-Funk Lowrider Anthem'],
  ['Westcoast Part 2', '/tracks/westcoast/#westcoast-part-2', '10io40izET8', 'Single'],
  ['Mirage Code', '/videos/#mirage-code', 'Psb3X9nQiO4', 'Video', 'MIRAGE CODE — Dark G-Funk'],
  ['Westbound', '/videos/westbound/', '2sA8HdaUaro', 'Video'],
  ['Chrome After Dark', '/videos/chrome-after-dark/', '8FZW1jduibA', 'Video'],
  ['Compton', '/videos/#compton-short', 'L_OuoeCuBG0', 'YouTube Short', 'Little Bro Hit the C-Walk to COMPTON'],
  ['Tyson Instinct', '/videos/#tyson-instinct', 'ynhGjeKh-BM', 'YouTube Short', 'LITTLE MIKE TYSON?! — TYSON INSTINCT'],
  ['This Baby’s C-Walk Is INSANE', '/videos/#westcoast-short', 'XVEKHvm8iEw', 'YouTube Short', 'This Baby’s C-Walk Is INSANE — WEST COAST']
];

export function releaseLabel(title, album) {
  return key(title) === key(album) ? 'Title track' : album;
}

export function findTracks(index, query, extras = []) {
  return search(index, query, extras, false);
}

export function searchCatalog(index, query) {
  return search(index, query, featured, true);
}

// Restrict suggestions to one typo in a full name. A changed number could
// identify a different part, remix or sequel, so keep all digits exact.
function oneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a.replace(/\D/g, '') !== b.replace(/\D/g, '')) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) {
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function suggest(index, extras, phrase) {
  if (phrase.length < 5 || phrase.length > 64) return [];
  const titles = index.flatMap(({album, tracks}) => [album, ...tracks.map(([name]) => name)]);
  titles.push(...extras.map(([name]) => name));
  const choices = new Set(titles.map(key).filter(name => name.length >= 5 && oneTypo(phrase, name)));
  if (choices.size !== 1) return [];
  const [choice] = choices;
  return matchesFor(index, [choice], extras, true)
    .filter(match => key(match.title) === choice)
    .map(match => ({...match, suggestion: true}));
}

const descriptors = new Set([
  'album', 'ep', 'single', 'official', 'music', 'video', 'visual', 'audio',
  'youtube', 'short', 'shorts', 'spotify'
]);

function search(index, query, extras, includeReleases) {
  const words = searchWords(query);
  const hits = matchesFor(index, words, extras, includeReleases);
  // Preserve real titles and their order before simplifying pasted video titles.
  if (hits.length || !words.length) return hits;
  const title = query.replace(/\b(?:by\s+)?don[\s.-]*rashid(?:official)?\b/gi, ' ');
  let fallback = searchWords(title).filter(word => !descriptors.has(word));
  if (/^westcoast(?:pt|part)?(?:ii|2|two)$/.test(fallback.join(''))) {
    fallback = ['westcoast', 'part', '2'];
  }
  if (fallback.join(' ') !== words.join(' ')) {
    const simplified = matchesFor(index, fallback, extras, includeReleases);
    if (simplified.length) return simplified;
  }
  // A pasted video caption can include a subtitle or the name of a Short.
  // Only use it when the regular title search came up empty.
  const caption = fallback.join('');
  if (!caption) return [];
  const alternate = caption === 'wepassedmyhousethreetimes' || caption === 'wepassedmyhousethreetimesneontown';
  if (alternate && includeReleases) return matchesFor([], ['neontown'], extras, false);
  const item = extras.find(([, , , , label]) => label && key(label) === caption);
  if (item) return matchesFor([], [key(item[0])], [item], false);
  return includeReleases ? suggest(index, extras, caption) : [];
}

function matchesFor(index, words, extras, includeReleases) {
  if (!words.length) return [];
  const phrase = words.join('');
  const matches = [];
  for (const {album, art, tracks, href, type} of index) {
    const albumKey = key(album);
    if (includeReleases && href && words.every(word => albumKey.includes(word))) {
      // Let a complete album open before a song of the same name. An exact
      // single or video still beats a partial album match like Lowrider Nights.
      matches.push({title: album, href, art, album: type + ' · ' + tracks.length + ' tracks',
        action: 'Open', rank: albumKey === phrase ? -1 : 1});
    }
    for (const [title, id] of tracks) {
      const titleKey = key(title);
      if (!words.every(word => titleKey.includes(word) || albumKey.includes(word))) continue;
      const rank = titleKey === phrase ? 0 : titleKey.startsWith(phrase) ? 1 : titleKey.includes(phrase) ? 2 : 3;
      matches.push({title, id, album, art, rank});
    }
  }
  for (const [title, href, cover, type] of extras) {
    const titleKey = key(title);
    if (!words.every(word => titleKey.includes(word))) continue;
    const art = href.startsWith(youtube) ? 'https://i.ytimg.com/vi/' + cover + '/hqdefault.jpg'
      : '/assets/editorial/' + cover + '.webp';
    matches.push({title, href, art,
      album: type === 'Video' ? 'Official video' : type,
      action: type === 'Single' ? 'Listen' : 'Watch',
      rank: titleKey === phrase ? 0 : titleKey.startsWith(phrase) ? 1 : 2});
  }
  // Keep album and track order when relevance is equal.
  return matches.sort((a, b) => a.rank - b.rank);
}

function enableSearch() {
  const index = JSON.parse(document.getElementById('track-index').textContent);
  const form = document.querySelector('.track-search');
  const input = form.querySelector('input');
  const clear = form.querySelector('button');
  const count = document.querySelector('.track-count');
  const results = document.getElementById('track-results');
  const row = document.getElementById('track-row');
  const albums = document.querySelector('.album-grid');
  const cover = document.querySelector('.album-feature-cover');
  const total = index.reduce((sum, entry) => sum + entry.tracks.length, 0);

  let previousQuery;
  function render() {
    previousQuery = input.value;
    const query = previousQuery.trim();
    const matches = searchCatalog(index, query);
    clear.hidden = !input.value;
    count.textContent = !query ? total + ' tracks across ' + index.length + ' releases, plus selected singles and videos'
      : !matches.length ? 'No results. Try another title or browse the albums below.'
      : matches[0].suggestion ? 'Did you mean “' + matches[0].title + '”?'
      : matches.length === 1 ? '1 result' : matches.length + ' results';
    results.replaceChildren(...matches.map(({title, id, album, art, href, action}) => {
      const item = row.content.cloneNode(true);
      const link = item.querySelector('a');
      link.href = href || 'https://open.spotify.com/track/' + id;
      if (href) item.querySelector('.album-track-service').textContent = action + ' →';
      if (href?.startsWith(youtube)) {
        link.dataset.video = title;
        const player = document.getElementById('lowrider-player');
        if (player && typeof player.showModal === 'function') {
          link.setAttribute('aria-haspopup', 'dialog');
          link.setAttribute('aria-controls', player.id);
        }
      }
      // Reuse the hero's chosen image rather than downloading a second format.
      const image = item.querySelector('img');
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => { image.src = '/assets/previews/dr-144.webp'; }, {once: true});
      image.src = cover?.currentSrc && cover.getAttribute('src') === art
        ? cover.currentSrc : art;
      item.querySelector('.album-track-name').textContent = title;
      item.querySelector('.track-album').textContent = releaseLabel(title, album);
      return item;
    }));
    results.hidden = !matches.length;
    albums.hidden = !!matches.length;
  }

  // A fresh fragment inherits the current query. An explicit empty string
  // distinguishes an existing unfiltered entry when going Back or Forward.
  function rememberSearch() {
    try {
      const state = history.state;
      if (state?.drTrackSearch !== input.value) {
        history.replaceState({...state, drTrackSearch: input.value}, '');
      }
    } catch { /* Search still works in restricted frames. */ }
  }

  function restoreSearch() {
    const saved = history.state?.drTrackSearch;
    if (typeof saved !== 'string') rememberSearch();
    else if (input.value !== saved) input.value = saved;
    if (input.value !== previousQuery) render();
  }

  function reset() {
    input.value = '';
    rememberSearch();
    render();
    input.focus();
  }

  input.addEventListener('input', event => {
    render();
    // A swipe back to another fragment can happen before change or pagehide.
    if (!event.isComposing) rememberSearch();
  });
  input.addEventListener('change', rememberSearch);
  results.addEventListener('click', event => {
    if (event.target.closest('a')) rememberSearch();
  });
  function clearOnEscape(event) {
    if (event.key === 'Escape' && !event.isComposing && input.value) {
      event.preventDefault();
      reset();
    }
  }
  form.addEventListener('keydown', clearOnEscape);
  results.addEventListener('keydown', clearOnEscape);
  form.addEventListener('submit', event => {
    event.preventDefault();
    results.querySelector('a')?.focus();
  });
  clear.addEventListener('click', reset);
  window.addEventListener('pagehide', rememberSearch);
  window.addEventListener('pageshow', event => {
    if (event.persisted) restoreSearch();
  });
  window.addEventListener('popstate', restoreSearch);
  window.addEventListener('hashchange', restoreSearch);
  const arrivingAtSearch = location.hash === '#find-track' && history.state?.drTrackSearch === undefined;
  restoreSearch();
  form.hidden = count.hidden = false;
  // Let the browser position the fragment under the sticky header. Never steal
  // focus from a visitor who has already started browsing or just went Back.
  if (arrivingAtSearch) {
    const focusFragment = () => {
      if (location.hash === '#find-track' && document.activeElement === document.body) {
        input.focus({preventScroll: true});
      }
    };
    // Some browsers clear focus when finishing native fragment navigation.
    requestAnimationFrame(focusFragment);
    window.addEventListener('pageshow', () => requestAnimationFrame(focusFragment), {once: true});
  }
  function focusSearch(event) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== '#find-track') location.hash = 'find-track';
    else document.getElementById('find-track').scrollIntoView({block: 'start'});
    input.focus({preventScroll: true});
  }
  for (const link of document.querySelectorAll('a[href="#find-track"], a[href="/albums/#find-track"]')) {
    link.addEventListener('click', focusSearch);
  }
}

if (typeof document !== 'undefined') enableSearch();
