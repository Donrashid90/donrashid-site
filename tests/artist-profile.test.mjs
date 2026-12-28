import test from "node:test";
import assert from "node:assert/strict";
import {readFile, stat} from "node:fs/promises";

const root = new URL("../", import.meta.url);
const page = path => readFile(new URL(path + "index.html", root), "utf8");
const entities = html => Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g),
  ([, source]) => JSON.parse(source)).flatMap(data => data["@graph"] ?? [data]);
const [home, about, press] = await Promise.all(["", "about/", "press/"].map(page));
const artist = entities(home).find(item => item["@type"] === "Person");
const website = entities(home).find(item => item["@type"] === "WebSite");

test("the hero links to DR Social alongside the four established profiles without scripts", () => {
  const badges = home.match(/<div class="profile-badges"[^>]*>([\s\S]*?)<\/div>/)[1];
  const links = [...badges.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  assert.deepEqual(links.map(([,href]) => new URL(href).hostname), [
    "open.spotify.com", "www.youtube.com", "www.tiktok.com", "www.instagram.com", "social.donrashid.com"
  ]);
  const [anchor, url, label] = links.at(-1);
  assert.equal(url, "https://social.donrashid.com/");
  assert.match(label, /DR Social[\s\S]*Connect with others/);
  assert.match(anchor, /target="_blank" rel="noopener noreferrer"/);
});

test("biography and press identify the same artist in visible text, social previews and structured data", () => {
  const profile = entities(about).find(item => item["@type"] === "ProfilePage");
  const media = entities(press).find(item => item["@type"] === "WebPage");
  assert.equal(profile.mainEntity["@id"], artist["@id"]);
  assert.deepEqual(profile.mainEntity.sameAs, artist.sameAs);
  assert.equal(profile.mainEntity.description, artist.description);
  assert.equal(media.about["@id"], artist["@id"]);
  assert.equal(media.about.name, artist.name);
  for (const [html, data] of [[about, profile], [press, media]]) {
    assert.equal(data.isPartOf["@id"], website["@id"]);
    assert.ok(html.includes('rel="canonical" href="' + data.url + '"'));
    assert.match(data.description, /Swiss–Kenyan .* from Bern/);
    assert.match(html.split("<main ")[1], /Swiss–Kenyan [^<]+ from Bern, Switzerland/);
    for (const field of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
      assert.ok(html.includes(field + ' content="' + data.description + '"'), field);
    }
    for (const field of ['property="og:image"', 'name="twitter:image"']) {
      assert.ok(html.includes(field + ' content="' + artist.image + '"'), field);
    }
  }
});

test("press kit points to the catalog masters and matching Spotify recordings", async () => {
  const catalog = entities(await page("albums/"))[0].mainEntity.itemListElement;
  const albums = await Promise.all(catalog.map(async ({url}) =>
    entities(await page(new URL(url).pathname.slice(1))).find(item => item["@type"] === "MusicAlbum")));
  for (const album of albums) {
    const image = new URL(album.image).pathname;
    assert.ok(press.includes('href="' + image + '" download="Don-Rashid-' + image.split("/").pop() + '"'), album.name);
  }
  const recordings = ["Neon Dragons", "Malindi Nights"].map(name =>
    albums.flatMap(album => album.track.itemListElement).find(track => track.item.name === name).item.url);
  const singles = entities(await page("tracks/westcoast/")).find(item => item["@type"] === "WebPage");
  recordings.push(singles.mainEntity.find(track => track.name === "Westcoast").sameAs[0]);
  const links = Array.from(press.matchAll(/href="(https:\/\/open\.spotify\.com\/track\/[^"]+)"/g), m => m[1]);
  assert.deepEqual(links.sort(), recordings.sort());
});

test("press thumbnails offer smaller files without duplicating the featured cover", async () => {
  const grid = press.split('<div class="press-art">')[1].split("</div>")[0];
  const thumbs = [...grid.matchAll(/<img src="(\/assets\/albums\/([^".]+)\.[^"]+)" srcset="([^"]+)" sizes="([^"]+)"/g)];
  assert.equal(thumbs.length, 3);
  for (const [, original, slug, variants, sizes] of thumbs) {
    const preview = "/assets/previews/" + slug + "-264.webp";
    assert.ok(variants.startsWith(preview + " 264w, " + original + " "));
    assert.equal(sizes, "(max-width: 620px) 50px, 60px");
    assert.ok((await stat(new URL(preview.slice(1), root))).size < (await stat(new URL(original.slice(1), root))).size);
  }
  const featured = press.match(/class="album-feature-cover" src="([^"]+)"/)[1];
  assert.ok(grid.includes('<img src="' + featured + '"'));
  assert.ok(!thumbs.some(([, original]) => original === featured));
});
