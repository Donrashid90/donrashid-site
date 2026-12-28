import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {searchCatalog} from '../albums/search.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const home = await read('index.html');
const script = await read('script.js');
const albums = await read('albums/index.html');
const index = JSON.parse(albums.match(/id="track-index">([\s\S]+?)<\/script>/)[1]);

test('all homepage section jumps keep the chosen mood and the original visit parameters', async () => {
  const header = home.match(/<nav class="dr-nav"[^>]*>(.*?)<\/nav>/)[1];
  const base = new URL('https://donrashid.com/?mood=chill&utm_source=profile#playlists');
  const links = [...header.matchAll(/href="([^"]*#\w+)"/g)].map(match => new URL(match[1], base));
  assert.deepEqual(links.map(link => link.hash), ['#playlists', '#merch', '#projects', '#contact']);
  for (const link of links) {
    assert.equal(link.search, base.search);
    assert.equal(link.pathname, base.pathname);
    assert.ok(albums.includes('href="/' + link.hash + '"'), 'Inner pages still lead home');
  }
  assert.ok((await read('artist.js')).includes('a[href^="#"]'));
});

test('every full video caption leads to the correct clip or track from the catalog', async () => {
  const videos = await read('videos/index.html');
  const cards = [...videos.matchAll(/<span class="video-cover"><img src="(.*?)"[^\n]*\n\s*<div class="video-copy">.*?<h3>(.*?)<\/h3>/g)];
  assert.equal(cards.length, 8);
  for (const [, cover, title] of cards) {
    const result = searchCatalog(index, '@DonRashidOfficial — ' + title + ' (Official Video)')[0];
    assert.equal(result?.art, cover, title);
  }
  assert.deepEqual(searchCatalog(index, 'West Coast Part Two'), searchCatalog(index, 'Westcoast Part 2'));
  assert.deepEqual(searchCatalog(index, 'West Coast Part Three'), []);
  assert.equal(searchCatalog(index, 'This Baby’s C-Walk Is INSANE — WEST COAST')[0].href, '/videos/#westcoast-short');
});

const element = (props = {}) => Object.assign(new EventTarget(), {
  setAttribute(key, value) { this[key] = value; },
  removeAttribute(key) { delete this[key]; },
  focus() { this.focused = true; }
}, props);
const click = (node, init) => {
  const event = Object.assign(new Event('click', {cancelable: true}), init);
  node.dispatchEvent(event);
  return event.defaultPrevented;
};

test('manual video changes reuse one dialog and keep the destinations, title and focus in sync', async () => {
  const links = [...home.matchAll(/data-video="([^"]+)" href="([^"]+)"/g)]
    .map(([,video,href]) => element({dataset: {video}, href}));
  const frame = element({children: [], replaceChildren(...nodes) { this.children = nodes; }});
  const title = element(), fallback = element(), spotify = element(), next = element(), nextTitle = element();
  const parts = {'.feature-player-frame': frame, 'h2': title, '[data-player-link]': fallback,
    '[data-player-spotify]': spotify, '.player-next': next, '[data-next-title]': nextTitle};
  const dialog = element({open: false, querySelector: sel => parts[sel],
    showModal() { assert.equal(this.open, false); this.open = true; }, close() { this.open = false; }});
  const window = element({matchMedia: () => ({matches: true})});
  const document = {body: {classList: {contains: name => name === 'dr-home'}},
    querySelector: sel => sel === '.feature-player' ? dialog : null,
    querySelectorAll: sel => sel === 'a[data-video]' ? links : [],
    createElement: type => ({type}), getElementById: () => null};
  runInNewContext(script, {document, window, URL});
  const [first, cover, trailer] = links;
  assert.equal(click(first, {ctrlKey: true}), false);
  assert.equal(click(cover, {button: 1}), false);
  assert.equal(frame.children.length, 0);
  assert.ok(click(cover));
  const pages = ['tracks/lowrider', 'tracks/westcoast', 'videos/westbound', 'videos/chrome-after-dark'];
  const seen = new Set();
  for (const path of pages) {
    const page = await read(path + '/index.html');
    assert.equal(frame.children.length, 1);
    const [video] = frame.children;
    const id = new URL(fallback.href).searchParams.get('v');
    assert.equal(video.type, 'iframe');
    assert.ok(page.includes('src="https://www.youtube-nocookie.com/embed/' + id + '"'));
    assert.equal(video.src, 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1');
    assert.equal(video.title, title.textContent + ' — Don Rashid');
    assert.equal(spotify.hidden, !path.startsWith('tracks/'));
    if (spotify.hidden) assert.equal(spotify.href, undefined);
    else assert.ok(page.includes('href="' + spotify.href + '"'));
    seen.add(id);
    const expected = nextTitle.textContent;
    click(next);
    assert.equal(expected, ' · ' + title.textContent);
  }
  assert.equal(seen.size, 4);
  assert.equal(fallback.href, cover.href);
  dialog.close();
  dialog.dispatchEvent(new Event('close'));
  assert.ok(cover.focused);
  assert.equal(frame.children.length, 0);
  click(trailer);
  assert.equal(fallback.href, trailer.href);
  assert.equal(spotify.href, undefined);
  click(next);
  assert.equal(fallback.href, first.href);
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(dialog.open, false);
  click(links.at(-1));
  dialog.dispatchEvent(new Event('close'));
  assert.equal(frame.children.length, 1, 'a late close must leave the new player alone');
});

test('intro accepts an upward swipe, ignores sideways motion and pinching, and cleans up', () => {
  const code = home.split('</dialog>')[1].match(/<script>([\s\S]*?)<\/script>/)[1];
  const video = element({canPlayType: () => 'probably', pause() {}, load() {}});
  const intro = element({querySelector: () => video, showModal() { this.open = true; },
    close() { this.open = false; }, remove() { this.removed = true; }});
  const window = element();
  let stopped;
  runInNewContext(code, {window, document: element({getElementById: () => intro}),
    navigator: {}, matchMedia: () => element({matches: false}), self: window, top: window,
    location: {hash:''}, scrollY: 0, performance: {getEntriesByType: () => []},
    getComputedStyle: () => ({position: 'fixed'}), sessionStorage: {getItem() {}, setItem() {}},
    AbortController, setTimeout: () => 1, clearTimeout() {},
    fetch: (url, {signal}) => { stopped = signal; return new Promise(() => {}); }});
  const touch = (type, ...points) => intro.dispatchEvent(Object.assign(new Event(type), {
    touches: points.map(([clientX,clientY]) => ({clientX,clientY}))}));
  assert.ok(intro.open);
  touch('touchstart', [10,120]);
  touch('touchmove', [95,80]);
  touch('touchstart', [10,120], [20,120]);
  touch('touchmove', [10,50]);
  assert.ok(intro.open);
  touch('touchstart', [10,120]);
  touch('touchmove', [12,105]);
  assert.ok(intro.open);
  touch('touchmove', [12,75]);
  assert.ok(intro.removed && stopped.aborted && !intro.open);
});
