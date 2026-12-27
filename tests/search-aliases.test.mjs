import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {searchCatalog} from '../albums/search.js';

const html = await readFile(new URL('../albums/index.html', import.meta.url), 'utf8');
const index = JSON.parse(html.match(/id="track-index">([\s\S]+?)<\/script>/)[1]);
const search = query => searchCatalog(index, query);

test('release aliases lead to the same results as the original titles', () => {
  for (const [query, canonical] of [
    ['Christmas EP', 'Christmas'],
    ['Westcoast Pt. 2', 'Westcoast Part 2'],
    ['Westcoast II', 'Westcoast Part 2'],
    ['Don-Rashid – West Coast Pt II (Official Audio)', 'Westcoast Part 2'],
    ['Westbound official video', 'Westbound'],
    ['@DonRashidOfficial — WESTBOUND (Official Music Video)', 'Westbound'],
    ['Malindi Nights by Don Rashid', 'Malindi Nights']
  ]) {
    const expected = search(canonical);
    assert.ok(expected.length, canonical);
    assert.deepEqual(search(query), expected, query);
  }
});

test('search opens the matching Short and shows its own thumbnail', () => {
  for (const [title, anchor, cover] of [
    ['Compton', 'compton-short', 'L_OuoeCuBG0'],
    ['Tyson Instinct', 'tyson-instinct', 'ynhGjeKh-BM']
  ]) {
    const [result] = search(title);
    assert.equal(result.href, '/videos/#' + anchor);
    assert.equal(result.title, title);
    assert.equal(result.action, 'Watch');
    assert.equal(result.album, 'YouTube Short');
    assert.equal(result.art, '/assets/editorial/' + cover + '.webp');
    assert.deepEqual(search(title + ' (YouTube Short)'), [result]);
  }
});

test('existing results retain their order and exact titles beat descriptor removal', () => {
  for (const [query, album, total] of [
    ['Hood Circuit', 'Hood Circuit', 10], ['Swiss Cheese', 'Swiss Cheeze', 12]
  ]) {
    const [release, ...tracks] = search(query);
    assert.equal(release.title, album);
    assert.equal(tracks.length + 1, total);
    assert.deepEqual(search(query + ' Album'), [release, ...tracks]);
  }
  const songs = [{album: 'Demo', tracks: [['Home', 'one'], ['Home Video', 'two']]}];
  assert.deepEqual(searchCatalog(songs, 'Home Video').map(song => song.id), ['two']);
  for (const query of ['Official video', 'Don Rashid EP', 'Westcoast III', 'Westbound unrelated']) {
    assert.deepEqual(search(query), [], query);
  }
});
