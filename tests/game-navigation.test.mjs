import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const load = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const script = await load('script.js');

test('game pages use local font faces and shared navigation assets', async () => {
  const home = await load('index.html');
  for (const path of ['game', 'arcade', 'games', 'lowrider']) {
    const html = await load(path + '/index.html');
    assert.doesNotMatch(html, /fonts\.(?:googleapis|gstatic)/);
    assert.match(html, /href="\/assets\/fonts\/games\.css/);
    if (path === 'game' || path === 'arcade') {
      for (const file of ['script.js', 'style.css']) {
        const asset = home.split('"/' + file)[1].split('"')[0];
        assert.ok(html.includes('/' + file + asset + '"'));
      }
      assert.match(html, /class="menu-toggle".*aria-controls="site-nav"/);
      assert.match(html, /<nav class="site-nav" id="site-nav"/);
    }
  }
});

test('the mobile menu releases game controls on Escape, links, desktop resize and page exit', () => {
  function element() {
    const listeners = {};
    const classes = new Set();
    return {
      addEventListener(key, fn) { listeners[key] = fn; },
      fire(key, event) { listeners[key](event); },
      setAttribute(key, value) { this[key] = value; },
      focus() { document.activeElement = this; },
      contains(node) { return this === node; },
      classList: {
        toggle(key, on) { if (on) classes.add(key); else classes.delete(key); },
        contains(key) { return classes.has(key); }
      }
    };
  }
  const nav = element(), toggle = element(), main = element(), media = element();
  media.matches = true;
  const window = {...element(), matchMedia: () => media};
  const document = {
    ...element(), body: element(),
    getElementById: id => id === 'site-nav' ? nav : null,
    querySelector: selector => selector.includes('menu-toggle') ? toggle : null,
    querySelectorAll: selector => selector.includes('main') ? [main] : []
  };
  runInNewContext(script, {window, document});
  function verify(open) {
    assert.equal(nav.classList.contains('open'), open);
    assert.equal(document.body.classList.contains('menu-open'), open);
    assert.equal(toggle['aria-expanded'], String(open));
    assert.equal(toggle['aria-label'], open ? 'Close navigation' : 'Open navigation');
    assert.equal(nav.inert, !open && media.matches);
    assert.equal(main.inert, open);
  }
  verify(false);
  toggle.fire('click');
  verify(true);
  document.fire('keydown', {key:'Escape'});
  verify(false);
  assert.equal(document.activeElement, toggle);
  toggle.fire('click');
  nav.fire('click', {target:{closest: () => true}});
  verify(false);
  toggle.fire('click');
  media.matches = false;
  media.fire('change');
  verify(false);
  nav.focus();
  media.matches = true;
  media.fire('change');
  verify(false);
  assert.equal(document.activeElement, toggle);
  toggle.fire('click');
  window.fire('pagehide');
  verify(false);
});
