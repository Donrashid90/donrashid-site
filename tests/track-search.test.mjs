import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildIndex} from '../scripts/update-track-index.mjs';
import {findTracks, featured, releaseLabel} from '../albums/search.js';

const read = path => readFile(new URL('..' + path, import.meta.url), 'utf8');
const catalog = await read('/albums/index.html');
const index = JSON.parse(catalog.match(/<script type="application\/json" id="track-index">([\s\S]+?)<\/script>/)[1]);

test('the search index follows the full discography and the published Spotify links', async () => {
  assert.deepEqual(index, await buildIndex(catalog), 'Run node scripts/update-track-index.mjs after editing album pages');
  const cards = [...catalog.matchAll(/<a class="album-card" href="([^"]+)"/g)];
  assert.equal(cards.length, index.length);
  for (const [i, {album, tracks}] of index.entries()) {
    const page = await read(cards[i][1] + 'index.html');
    const links = [...page.matchAll(/<li class="album-track"[^>]*><a href="https:\/\/open\.spotify\.com\/track\/(\w+)"/g)];
    assert.deepEqual(tracks.map(([, id]) => id), links.map(match => match[1]), album);
    for (const [title, id] of tracks) {
      assert.ok(findTracks(index, title).some(hit => hit.id === id && hit.album === album), title);
    }
  }
});

test('title matches come before album matches, even when a remix appears earlier', () => {
  const hits = findTracks(index, 'chocolate dreams');
  assert.equal(hits[0].title, 'Chocolate Dreams');
  assert.equal(hits[1].title, 'Chocolate Dreams (8-Bit Remix)');
  const african = findTracks(index, 'african analog');
  assert.equal(african[0].title, 'African Analog');
  assert.equal(african.length, index.find(entry => entry.album === 'African Analog').tracks.length);
});

test('partial song and album searches tolerate accents, punctuation, spaces and mixed case', () => {
  const titles = query => findTracks(index, query).map(track => track.title);
  assert.deepEqual(titles('  ZÜRICH '), ['Zurich After Dark']);
  assert.deepEqual(titles('8bit'), titles('8-Bit'));
  assert.deepEqual(titles('8 bit   remix'), ['Chocolate Dreams (8-Bit Remix)']);
  assert.deepEqual(titles('swiss   sno'), ['Chrome & Snow']);
  assert.deepEqual(titles('low rider 198'), ['Lowrider 198X']);
  for (const query of ['', '   ', '?', 'nonexistent', '<script>']) assert.deepEqual(titles(query), []);
});

test('the search jump and album covers remain available without scripts', () => {
  assert.match(catalog, /id="find-track"/);
  assert.match(catalog, /<form role="search" class="track-search" hidden>/);
  assert.match(catalog, /<div class="album-grid release-catalog">/);
  assert.match(catalog, /role="status" aria-atomic="true"/);
});

test('lookups for featured singles and videos land on their own pages first', async () => {
  for (const [title, href, cover] of featured) {
    assert.equal(findTracks(index, title, featured)[0].href, href);
    const [path, id] = href.split('#');
    const page = await read(path + 'index.html');
    if (id) assert.ok(page.includes('id="' + id + '"'));
    assert.ok((await readFile(new URL('../assets/editorial/' + cover + '.webp', import.meta.url))).length > 0);
  }
});

test('the track subtitle avoids duplicating the title but identifies other records', () => {
  for (const entry of index) {
    for (const [name] of entry.tracks) {
      const label = releaseLabel(name, entry.album);
      assert.notEqual(label, name);
      if (name === entry.album) assert.equal(label, 'Title track');
    }
  }
  assert.equal(releaseLabel('Malindi Nights', 'African Analog'), 'African Analog');
});
