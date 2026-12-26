// Match punctuation and spacing variants such as “8 bit”, “8-bit” and “8bit”.
const key = value => value.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

// Featured releases have their own pages outside the album and EP tracklists.
export const featured = [
  ['Lowrider', '/tracks/lowrider/#watch', 'lYDPsgbOppM', 'Video'],
  ['Westcoast', '/tracks/westcoast/#westcoast', '10io40izET8', 'Single'],
  ['Westcoast Part 2', '/tracks/westcoast/#westcoast-part-2', '10io40izET8', 'Single'],
  ['Westbound', '/videos/westbound/', '2sA8HdaUaro', 'Video'],
  ['Chrome After Dark', '/videos/chrome-after-dark/', '8FZW1jduibA', 'Video']
];

export function releaseLabel(title, album) {
  return key(title) === key(album) ? 'Title track' : album;
}

export function findTracks(index, query, extras = []) {
  const words = query.trim().split(/\s+/).map(key).filter(Boolean);
  if (!words.length) return [];
  const phrase = words.join('');
  const matches = [];
  for (const {album, art, tracks} of index) {
    const albumKey = key(album);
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
    matches.push({title, href, art: '/assets/editorial/' + cover + '.webp',
      album: type === 'Single' ? 'Single' : 'Official video',
      action: type === 'Single' ? 'Listen' : 'Watch', rank: titleKey === phrase ? 0 : 2});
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
  const total = index.reduce((sum, entry) => sum + entry.tracks.length, 0);

  let previousQuery;
  function render() {
    previousQuery = input.value;
    const query = previousQuery.trim();
    const matches = findTracks(index, query, featured);
    clear.hidden = !input.value;
    count.textContent = !query ? total + ' tracks across ' + index.length + ' releases, plus selected singles and videos'
      : !matches.length ? 'No results. Try another title or browse the albums below.'
      : matches.length === 1 ? '1 result' : matches.length + ' results';
    results.replaceChildren(...matches.map(({title, id, album, art, href, action}) => {
      const item = row.content.cloneNode(true);
      item.querySelector('a').href = href || 'https://open.spotify.com/track/' + id;
      if (href) item.querySelector('.album-track-service').textContent = action + ' →';
      item.querySelector('img').src = art;
      item.querySelector('.album-track-name').textContent = title;
      item.querySelector('.track-album').textContent = releaseLabel(title, album);
      return item;
    }));
    results.hidden = !matches.length;
    albums.hidden = !!matches.length;
  }

  function reset() {
    input.value = '';
    render();
    input.focus();
  }

  input.addEventListener('input', render);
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
  // History traversal can restore the input after the initial render.
  window.addEventListener('pageshow', () => {
    if (input.value !== previousQuery) render();
  });
  render();
  form.hidden = count.hidden = false;
}

if (typeof document !== 'undefined') enableSearch();
