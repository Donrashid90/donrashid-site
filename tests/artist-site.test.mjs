import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const origin = "https://donrashid.com";
const paths = Array.from((await read("sitemap.xml")).matchAll(/<loc>([^<]+)<\/loc>/g), m => new URL(m[1]).pathname);
const pages = new Map(await Promise.all(paths.map(async path => [path, await read(path.slice(1) + "index.html")])));
const home = pages.get("/");
const ids = page => Array.from(page.matchAll(/\sid="([^"]+)"/g), m => m[1]);

test("each listed page has a unique canonical URL, heading, title and description", () => {
  const titles = new Set(), descriptions = new Set();
  assert.equal(paths.length, pages.size);
  for (const [path, page] of pages) {
    assert.ok(page.includes('rel="canonical" href="' + origin + path + '"'), path);
    assert.equal((page.match(/<h1\b/g) || []).length, 1, path);
    const title = page.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = page.match(/name="description" content="([^"]+)"/)?.[1];
    assert.ok(title && !titles.has(title), path);
    assert.ok(description && !descriptions.has(description), path);
    titles.add(title);
    descriptions.add(description);
    for (const m of page.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g))
      assert.doesNotThrow(() => JSON.parse(m[1]), path);
  }
});

test("in-page links and accessible references have unique, existing targets", () => {
  for (const [path, page] of pages) {
    const targets = ids(page);
    assert.equal(targets.length, new Set(targets).size, path);
    for (const ref of page.matchAll(/(?:aria-labelledby|aria-describedby|aria-controls)="([^"]+)"/g)) {
      for (const id of ref[1].split(/\s+/)) assert.ok(targets.includes(id), path + "#" + id);
    }
    for (const link of page.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
      const to = new URL(link[1], origin + path);
      if (to.origin !== origin || !to.pathname.endsWith("/")) continue;
      assert.ok(pages.has(to.pathname), path + " → " + to.pathname);
      if (to.hash) assert.ok(ids(pages.get(to.pathname)).includes(to.hash.slice(1)), to.href);
    }
  }
});

test("all playlist covers have distinct YouTube destinations and a usable filter", () => {
  const buttons = Array.from(home.matchAll(/<button [^>]*data-mood="([^"]+)"/g), m => m[1]);
  const covers = [...home.matchAll(/<a data-vibe="([^"]+)" href="https:\/\/www.youtube.com\/playlist\?list=([^"]+)"/g)];
  assert.equal(covers.length, 12);
  assert.equal(new Set(covers.map(m => m[2])).size, covers.length);
  assert.deepEqual(new Set(buttons), new Set(["all", ...covers.map(m => m[1])]));
  assert.match(home, /class="mood-tools" hidden/);
});

test("video links retain a direct fallback and no embedded player loads on the home page", () => {
  const triggers = [...home.matchAll(/<a [^>]*data-video="([^"]+)" href="https:\/\/www.youtube.com\/watch\?v=([\w-]{11})"/g)];
  const lowrider = triggers.filter(m => m[1] === "LOWRIDER");
  assert.equal(lowrider.length, 2);
  assert.equal(lowrider[0][2], lowrider[1][2]);
  assert.equal(new Set(triggers.map(m => m[2])).size, 3);
  assert.doesNotMatch(home, /<iframe\b/);
  assert.match(home, /<form method="dialog">/);
});

test("all four official collections lead to distinct products and the kids size guide remains available", () => {
  const items = Array.from(home.matchAll(/href="https:\/\/shop.donrashid.com\/products\/([^"]+)"/g), m => m[1]);
  assert.equal(items.length, new Set(items).size);
  for (const [group, number] of Object.entries({signature: 4, pink: 3, kids: 4, essentials: 3})) {
    assert.ok(home.includes('id="' + group + '"'));
    assert.equal(items.filter(item => item.startsWith("dr-" + group + "-")).length, number);
  }
  assert.equal((home.match(/<caption>/g) || []).length, 4);
  assert.equal((home.match(/name="kids-color"/g) || []).length, 3);
});

test("Signature links all four black and gold pieces to their own shop pages", () => {
  const list = home.match(/<ul [^>]*aria-label="DR Signature products">([\s\S]*?)<\/ul>/)[1];
  const pieces = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(m => m[1]);
  assert.equal(pieces.length, 4);
  assert.match(pieces[0], /href="https:\/\/shop\.donrashid\.com\/products\/dr-signature-black-hoodie"/);
  assert.match(pieces[1], /href="https:\/\/shop\.donrashid\.com\/products\/dr-signature-black-joggers"/);
  for (const [index, name] of ["Tee", "Cap"].entries()) {
    const piece = pieces[index + 2];
    assert.ok(piece.includes('>Black ' + name + '<'));
    assert.ok(piece.includes('href="https://shop.donrashid.com/products/dr-signature-black-' + name.toLowerCase() + '"'));
    assert.ok(piece.includes('src="https://cdn.fourthwall.com/customizations/'));
    assert.ok(piece.includes(index ? 'embroidered on the front' : 'printed over the heart'));
    assert.doesNotMatch(piece, /Coming soon/i);
  }
});

test("visitors reach the public project page before a restricted workspace", () => {
  assert.match(home, /href="\/trade\/"/);
  assert.doesNotMatch(home, /href="https:\/\/trade\.donrashid\.com\//);
  assert.match(pages.get("/trade/"), /href="https:\/\/trade\.donrashid\.com\//);
});

test("the not-found page links back to the site even from nested URLs", async () => {
  const page = await read("404.html");
  assert.match(page, /content="noindex/);
  for (const m of page.matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(m[1].startsWith("/"), m[1]);
});

test("the Christmas EP is discoverable with the same cover and five Spotify tracks across the catalog", async () => {
  const path = "/albums/christmas-on-the-westside/";
  const release = pages.get(path);
  const parse = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
  const schema = parse(release);
  const catalog = parse(pages.get("/albums/")).mainEntity.itemListElement;
  assert.equal(schema.name, "CHRISTMAS ON THE WESTSIDE");
  assert.equal(schema.albumReleaseType, "https://schema.org/EPRelease");
  assert.equal(schema.numTracks, 5);
  const entry = catalog.find(item => item.url === origin + path);
  assert.equal(entry?.name, schema.name);
  assert.ok(catalog.every((item, i) => item.position === i + 1 && pages.has(new URL(item.url).pathname)));
  for (const page of [home, pages.get("/music/"), pages.get("/albums/")]) {
    assert.ok(page.includes('href="' + path + '"'));
  }
  const imagePath = new URL(schema.image).pathname;
  for (const page of [home, pages.get("/albums/"), release]) {
    assert.ok(page.includes('src="' + imagePath + '"'));
  }
  assert.ok((await readFile(new URL(".." + imagePath, import.meta.url))).length > 0);
  const visible = [...release.matchAll(/class="album-track"><a href="([^"]+)"[^>]*>.*?class="album-track-name">([^<]+)</g)];
  const tracks = schema.track.itemListElement;
  assert.equal(visible.length, 5);
  assert.equal(new Set(visible.map(m => m[1])).size, 5);
  assert.deepEqual(visible.map((m, i) => [i + 1, m[1], m[2]]), tracks.map(t => [t.position, t.item.url, t.item.name]));
});

test("release and video cards match the structured lists in visible order", () => {
  for (const [path, selector, size] of [
    ["/music/", "tile", 5], ["/videos/", "video-link", 8], ["/west-coast-g-funk/", "video-link", 4]
  ]) {
    const page = pages.get(path);
    const data = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
    const list = (data["@graph"]?.find(item => item.mainEntity) || data).mainEntity.itemListElement;
    const cards = [...page.matchAll(new RegExp('<a class="' + selector + '(?: [^"]+)?" href="([^"]+)"[^>]*>([\\s\\S]*?)</a>', 'g'))];
    assert.equal(cards.length, size, path);
    assert.deepEqual(cards.map(([_, href], i) => [i + 1, new URL(href, origin).href]),
      list.map(({position, url}) => [position, url]), path);
    for (const card of cards) assert.match(card[2], /<h3>/);
  }
});

test("album covers play the right record and all albums appear in related links", () => {
  const records = paths.filter(path => /^\/albums\/.+\/$/.test(path));
  const recommendations = new Set();
  for (const path of records) {
    const page = pages.get(path);
    const url = page.match(/album-action-primary" href="([^"]+)"/)[1];
    assert.match(url, /^https:\/\/open\.spotify\.com\/album\//);
    assert.equal(page.match(/class="album-feature-cover-link" href="([^"]+)"/)[1], url);
    const related = [...page.matchAll(/class="album-card" href="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(related).size, 3);
    assert.ok(!related.includes(path));
    related.forEach(url => recommendations.add(url));
  }
  assert.deepEqual(recommendations, new Set(records));
});

test("press downloads and copy buttons use the displayed sources", () => {
  const press = pages.get("/press/");
  const covers = [...press.matchAll(/<a href="(\/assets\/albums\/[^"]+)" download="[^"]+"[^>]*>\s*<img src="([^"]+)"/g)];
  assert.equal(covers.length, 7);
  for (const [, href, src] of covers) assert.equal(href, src);
  for (const page of [press, home]) {
    for (const [, id] of page.matchAll(/data-copy="([^"]+)"/g)) assert.ok(ids(page).includes(id));
  }
});

test("product links include fit or size information and preview guidance comes first", () => {
  const pieces = [...home.matchAll(/<a href="https:\/\/shop.donrashid.com\/products\/[^"]+" aria-labelledby="([^"]+)" aria-describedby="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.equal(pieces.length, 14);
  for (const [, caption, collection, body] of pieces) {
    assert.ok(body.includes('<span class="dr-caption" id="' + caption + '">'));
    assert.ok(home.includes('<h2 id="' + collection + '">'));
    assert.match(body, /<strong>.*<\/strong>/);
    assert.equal((body.match(/<small id="[^"]+">[^<]+<\/small>/g) || []).length, collection === 'kids-title' ? 2 : 1);
  }
  assert.ok(home.indexOf('id="kids-preview"') < home.indexOf('aria-label="DR Kids products"'));
});

test("the playlist footer offers two actual links with a return to the board", () => {
  const footer = home.match(/<div class="mood-end">([\s\S]*?)<\/div>/)[1];
  assert.match(footer, /<a href="#playlists">/);
  assert.match(footer, /<a href="https:\/\/www.youtube.com\/@donrashidofficial\/playlists"/);
});

test("the mobile header stays one row during script loading and retains its fallback", async () => {
  const css = await read("artist.css");
  assert.match(css, /\.dr-nav-pending \.dr-menu\[aria-expanded="false"\] \+ \.dr-nav,/);
  const entries = [...pages.values()].filter(html => html.includes('class="dr-menu"'));
  assert.ok(entries.length > 0);
  for (const html of entries) {
    const head = html.split('</head>')[0];
    assert.match(head, /classList.add\('dr-nav-pending'\)/);
    assert.match(head, /DOMContentLoaded.*classList.remove\('dr-nav-pending'\)/);
    assert.match(html, /<nav class="dr-nav" id="dr-nav" aria-label="Main navigation">/);
  }
});

test("Spotify links expose the visible track numbers, song names and service to voice control", () => {
  let songs = 0;
  for (const page of pages.values()) {
    for (const [,link] of page.matchAll(/<li class="album-track"[^>]*>(<a href="https:\/\/open\.spotify\.com\/track\/.*?<\/a>)<\/li>/g)) {
      assert.doesNotMatch(link, /aria-label=/);
      assert.match(link, /<span class="album-track-number">\d+<\/span><span class="album-track-name">[^<]+<\/span><span class="album-track-service">Spotify /);
      songs++;
    }
  }
  assert.ok(songs > 0);
});

test("responsive artwork candidates exist and match their advertised widths", async () => {
  const images = new Map();
  for (const page of pages.values()) {
    for (const [, variants] of page.matchAll(/\ssrcset="([^"]+)"/g)) {
      for (const item of variants.split(',')) {
        const [src, width] = item.trim().split(/\s+/);
        if (!src.startsWith('/assets/previews/') || !width) continue;
        if (!images.has(src)) images.set(src, await readFile(new URL('..' + src, import.meta.url)));
        const bytes = images.get(src);
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
        const type = bytes.toString('ascii', 12, 16);
        const actual = type === 'VP8X' ? 1 + bytes.readUIntLE(24, 3) : bytes.readUInt16LE(26) & 0x3fff;
        assert.equal(width, actual + 'w', src);
      }
    }
  }
  const covers = [...home.matchAll(/class="feature-album-link"[^>]+>\s*<img src="([^"]+)" srcset="([^ ]+) 264w/g)];
  assert.equal(covers.length, 4);
  for (const [,original,thumb] of covers) {
    const full = await readFile(new URL('..' + original, import.meta.url));
    assert.ok(images.get(thumb).length < full.length, thumb);
  }
});

test('Christmas EP preloads the same compact image as its visible cover, with a JPEG fallback', async () => {
  const src = '/assets/previews/christmas-on-the-westside-640.avif';
  const original = '/assets/albums/christmas-on-the-westside.jpg';
  for (const path of ['/albums/', '/albums/christmas-on-the-westside/']) {
    const html = pages.get(path);
    assert.ok(html.includes('<link rel="preload" href="' + src + '" as="image" type="image/avif"'));
    assert.ok(html.includes('<picture><source srcset="' + src + '" type="image/avif"><img class="album-feature-cover" src="' + original + '"'));
  }
  const bytes = await readFile(new URL('..' + src, import.meta.url));
  assert.equal(bytes.toString('ascii',4,12),'ftypavif');
  assert.ok(bytes.length < (await readFile(new URL('..' + original, import.meta.url))).length);
});
