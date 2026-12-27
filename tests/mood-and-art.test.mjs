import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const home = await read('index.html'), script = await read('script.js');
const root = 'https://donrashid.com/';

function board(url, restricted = false) {
  const location = new URL(url, root);
  const window = Object.assign(new EventTarget(), {matchMedia: () => ({matches: true})});
  const state = {other: 'untouched'};
  const history = {state, replaceState(saved, title, next) {
    assert.equal(saved, state);
    if (restricted) throw Error('Storage restricted');
    location.href = next;
  }};
  const buttons = Array.from(home.matchAll(/data-mood="(\w+)" aria-pressed="(\w+)"/g), ([, mood, pressed]) =>
    Object.assign(new EventTarget(), {dataset: {mood}, pressed,
      getAttribute() { return this.pressed; },
      setAttribute(k, v) { assert.equal(k, 'aria-pressed'); this.pressed = v; }}));
  const covers = Array.from(home.matchAll(/data-vibe="(\w+)"/g), ([, vibe]) => ({dataset: {vibe}}));
  const status = {textContent: '12 playlists'};
  const tools = {hidden: true, querySelectorAll: () => buttons, querySelector: () => status};
  const document = {body: {classList: {contains: name => name === 'dr-home'}},
    querySelectorAll: s => s.includes('data-vibe') ? covers : [],
    getElementById: () => null, querySelector: s => s === '.mood-tools' ? tools : null};
  runInNewContext(script, {document, location, window, history, URL});
  assert.equal(tools.hidden, false);
  return {location, select: value => buttons.find(b => b.dataset.mood === value).dispatchEvent(new Event('click')),
    visit(href, event) {location.href = href; window.dispatchEvent(new Event(event));},
    check(value) {
      assert.deepEqual(buttons.filter(b => b.pressed === 'true').map(b => b.dataset.mood), [value]);
      const visible = covers.filter(cover => !cover.hidden);
      assert.equal(visible.length, value === 'all' ? 12 : 3);
      assert.ok(visible.every(x => value === 'all' || x.dataset.vibe === value));
      assert.equal(status.textContent, visible.length + ' playlists');
    }};
}

test('each mood can be shared, reloaded and cleared without dropping other URL fields', () => {
  const b = board('?from=profile');
  for (const filter of ['energy','cruise','chill','stories','all']) {
    b.select(filter);
    b.check(filter);
    const u = b.location;
    assert.equal(u.hash, '#playlists');
    assert.equal(u.searchParams.get('from'), 'profile');
    assert.equal(u.searchParams.get('mood'), filter === 'all' ? null : filter);
    board(u.href).check(filter);
  }
});

test('invalid moods, history traversal and browsers without history writes stay usable', () => {
  const b = board('?mood=invalid#playlists', true);
  b.check('all');
  b.select('stories');
  b.check('stories');
  b.visit(root + '?mood=chill#playlists', 'popstate');
  b.check('chill');
  b.visit(root + '#playlists', 'pageshow');
  b.check('all');
});

test('cover, background and preload point to the same EP art in both image formats', async () => {
  const css = await read('albums.css');
  assert.match(css, /image-set\(var\(--album-avif\) type\("image\/avif"\), var\(--album-art\) type\("image\/jpeg"\)\)/);
  for (const page of ['albums/', 'albums/christmas-on-the-westside/']) {
    const html = await read(page + 'index.html');
    const [,avif,jpeg] = html.match(/album-feature has-avif" style="--album-avif:url\('([^']+)'\);--album-art:url\('([^']+)'\)/);
    assert.ok(html.includes('<link rel="preload" href="' + avif + '"'));
    assert.ok(html.includes('<picture><source srcset="' + avif + '" type="image/avif"><img class="album-feature-cover" src="' + jpeg + '"'));
  }
});
