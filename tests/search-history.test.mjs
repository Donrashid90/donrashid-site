import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read = file => readFile(new URL('../albums/' + file, import.meta.url), 'utf8');
const script = (await read('search.js')).replace(/^export /gm, '');
const index = (await read('index.html')).match(/id="track-index">([\s\S]+?)<\/script>/)[1];

function catalog() {
  class Element extends EventTarget {
    value = '';
    children = {};
    querySelector(key) { return this.children[key] ??= new Element(); }
    getElementById(id) { return this.querySelector('#' + id); }
    replaceChildren(...rows) { this.rows = rows; }
    fire(type, data) { this.dispatchEvent(Object.assign(new Event(type), data)); }
    focus() {}
  }
  const window = new Element(), document = new Element();
  const history = {state: {other: 42}, replaceState(state) { this.state = state; }};
  document.getElementById('track-index').textContent = index;
  document.getElementById('track-row').content = {cloneNode: () => new Element()};
  runInNewContext(script, {window, document, history});
  const form = document.querySelector('.track-search');
  const input = form.querySelector('input');
  const results = document.getElementById('track-results');
  return {
    history, window,
    type(value, isComposing = false) { input.value = value; input.fire('input', {isComposing}); },
    clear() { form.querySelector('button').fire('click'); },
    visit(state) { history.state = state; window.fire('popstate'); window.fire('hashchange'); },
    verify(value, firstTitle) {
      assert.equal(input.value, value);
      assert.equal(results.rows[0]?.querySelector('.album-track-name').textContent, firstTitle);
      assert.equal(document.querySelector('.album-grid').hidden, !!firstTitle);
    }
  };
}

test('new search fragments inherit the query, then Back and Forward restore separate results', () => {
  const c = catalog();
  c.type('hood');
  const base = c.history.state;
  assert.equal(base.other, 42);
  c.visit(null);
  c.verify('hood', 'Hood Circuit');
  c.type('swiss');
  const fragment = c.history.state;
  c.visit(base);
  c.verify('hood', 'Hood Circuit');
  c.visit(fragment);
  c.verify('swiss', 'Swiss Cheeze');
  c.clear();
  const cleared = c.history.state;
  c.visit(base);
  c.visit(cleared);
  c.verify('');
});

test('an initially empty entry and an unfinished edit survive history traversal', () => {
  const c = catalog();
  const empty = c.history.state;
  c.visit(null);
  c.type('hood');
  c.type('chrome', true);
  c.window.fire('pageshow', {persisted: false});
  c.verify('chrome', 'Chrome & Snow');
  c.window.fire('pagehide');
  const edited = c.history.state;
  c.visit(empty);
  c.verify('');
  c.history.state = edited;
  c.window.fire('pageshow', {persisted: true});
  c.verify('chrome', 'Chrome & Snow');
});
