import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const videos = await read('videos/index.html');
const guide = await read('west-coast-g-funk/index.html');
const cards = page => [...page.matchAll(/<a class="video-link" href="([^"]+)"([^>]*)>([\s\S]*?)<\/a>/g)];

test('video links use their visible captions and describe external playback separately', async () => {
  for (const page of [videos, guide]) {
    assert.match(page, /id="youtube-target" hidden>Opens YouTube in a new tab\./);
    for (const [, href, attrs, body] of cards(page)) {
      assert.doesNotMatch(attrs, /aria-label(?:ledby)?=/);
      assert.match(body, /<img [^>]*alt=""/);
      assert.match(body, /<p class="label">[^<]+<\/p>\s*<h3>[^<]+<\/h3>/);
      const poster = body.match(/src="\/assets\/editorial\/([\w-]{11})\.webp"/)[1];
      if (href.startsWith('/videos/')) {
        assert.doesNotMatch(attrs, /target="_blank"|aria-describedby="youtube-target"/);
        const player = await read(href.slice(1) + 'index.html');
        assert.ok(player.includes('src="https://www.youtube-nocookie.com/embed/' + poster + '"'));
      } else {
        assert.equal(href, 'https://www.youtube.com/watch?v=' + poster);
        assert.match(attrs, /target="_blank"/);
        assert.match(attrs, /aria-describedby="youtube-target"/);
      }
    }
  }
  const subscribe = videos.match(/<a [^>]*sub_confirmation=1[^>]*>Subscribe on YouTube/)[0];
  assert.doesNotMatch(subscribe, /aria-label(?:ledby)?=/);
});

test('video fragments focus the named card for the intended clip without adding a tab stop', () => {
  for (const [id, video] of [
    ['mirage-code', 'Psb3X9nQiO4'],
    ['compton-short', 'L_OuoeCuBG0'],
    ['tyson-instinct', 'ynhGjeKh-BM']
  ]) {
    const article = [...videos.matchAll(/<article ([^>]+)>([\s\S]*?)<\/article>/g)]
      .find(([, attrs]) => attrs.includes('id="' + id + '"'));
    assert.ok(article, id);
    assert.match(article[1], /tabindex="-1"/);
    const [[, href, attrs]] = cards(article[2]);
    assert.equal(href, 'https://www.youtube.com/watch?v=' + video);
    const label = article[1].match(/aria-labelledby="([^"]+)"/)[1];
    assert.ok(attrs.includes('id="' + label + '"'));
  }
});

test('short landscape windows reserve room for the video and both controls', async () => {
  const css = await read('home-feature.css');
  const landscape = css.match(/\(orientation:\s*landscape\) and \(max-height:\s*(\d+)px\)\s*\{([\s\S]*?)\n}/);
  assert.ok(landscape && Number(landscape[1]) >= 640);
  const frame = landscape[2].match(/\.feature-player-frame\s*\{([^}]+)}/)[1];
  for (const unit of ['vh', 'dvh']) {
    assert.ok(frame.includes('(100' + unit + ' - 130px) * 16 / 9'));
  }
  assert.match(landscape[2], /safe-area-inset-left/);
  assert.match(landscape[2], /safe-area-inset-right/);
  assert.match(landscape[2], /overflow:\s*auto/);
});
