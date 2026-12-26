// Run node scripts/update-track-index.mjs when an album or its tracklist changes.
import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const catalog = new URL('../albums/index.html', import.meta.url);
const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);

export async function buildIndex(html) {
  const albums = schema(html).mainEntity.itemListElement;
  return Promise.all(albums.map(async ({url}) => {
    const path = new URL(url).pathname;
    if (!/^\/albums\/[a-z0-9-]+\/$/.test(path)) throw new Error('Unexpected album path ' + path);
    const album = schema(await readFile(new URL('..' + path + 'index.html', import.meta.url), 'utf8'));
    const tracks = album.track.itemListElement.map(({item}) => {
      const match = item.url.match(/^https:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]{22})$/);
      if (!match || !item.name) throw new Error('Invalid track in ' + album.name);
      return [item.name, match[1]];
    });
    if (!tracks.length || tracks.length !== album.numTracks) throw new Error('Track count mismatch in ' + album.name);
    const type = album.albumReleaseType === 'https://schema.org/EPRelease' ? 'EP' : 'Album';
    return {album: album.name, href: path, type, art: new URL(album.image).pathname, tracks};
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await readFile(catalog, 'utf8');
  const index = await buildIndex(html);
  const lines = index.map(entry => '    ' + JSON.stringify(entry).replaceAll('<', '\\u003c'));
  const marker = /(<script type="application\/json" id="track-index">)[\s\S]*?<\/script>/;
  if (!marker.test(html)) throw new Error('Missing track index');
  await writeFile(catalog, html.replace(marker, (_, start) => start + '\n  [\n' + lines.join(',\n') + '\n  ]\n  </script>'));
}
