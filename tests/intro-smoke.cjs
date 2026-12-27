'use strict';

// node tests/intro-smoke.cjs [chrome|chromium|webkit|--server-check] [site-root]
// Uses only loopback, an isolated profile per scenario, and the actual video.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const [engine = 'chrome', directory] = process.argv.slice(2);
const parent = path.resolve(__dirname, '..');
const root = fs.realpathSync(directory || (fs.existsSync(path.join(parent, 'index.html'))
  ? parent : path.join(parent, 'site')));
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.avif': 'image/avif'
};

// WebKit probes byte ranges before playing an MP4.
const server = http.createServer((req, res) => {
  const fail = status => res.writeHead(status).end();
  try {
    if (!['GET', 'HEAD'].includes(req.method)) return fail(405);
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (name.split('/').some(part => part.startsWith('.'))) return fail(404);
    const file = fs.realpathSync(path.join(root, name.endsWith('/') ? name + 'index.html' : name));
    if (!file.startsWith(root + path.sep)) return fail(404);
    const stat = fs.statSync(file);
    if (!stat.isFile()) return fail(404);
    const size = stat.size;
    if (name.endsWith('.mp4')) console.log('MEDIA',name,req.headers.range || 'full');
    let start = 0, end = size - 1;
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    if (req.headers.range) {
      const parts = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      if (!parts || (!parts[1] && !parts[2])) return fail(416);
      if (parts[1]) {
        start = Number(parts[1]);
        if (parts[2]) end = Math.min(end, Number(parts[2]));
      } else start = Math.max(0, size - Number(parts[2]));
      if (start > end) {
        res.setHeader('Content-Range', 'bytes */' + size);
        return fail(416);
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    }
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD' || !size) return res.end();
    const stream = fs.createReadStream(file, {start, end});
    res.once('close', () => stream.destroy());
    stream.on('error', () => res.destroy()).pipe(res);
  } catch { fail(404); }
});

async function serverCheck(base) {
  const html = fs.readFileSync(path.join(root, 'index.html'));
  const full = await fetch(base);
  assert.equal(full.status, 200);
  assert.deepEqual(Buffer.from(await full.arrayBuffer()), html);
  for (const [range, start, end] of [['0-1', 0, 2], ['9-', 9, html.length], ['-41', html.length - 41, html.length]]) {
    const response = await fetch(base, {headers: {Range: 'bytes=' + range}});
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), 'bytes ' + start + '-' + (end - 1) + '/' + html.length);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), html.subarray(start, end));
  }
  assert.equal((await fetch(base, {headers: {Range: 'bytes=' + html.length + '-'}})).status, 416);
  assert.equal((await fetch(base + '/.git/config')).status, 404);
  console.log('PASS loopback and video byte-range support');
}

async function test(browser, base, mode, mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? {width: 390, height: 844} : {width: 1440, height: 900},
    isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
    reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference'
  });
  page.setDefaultTimeout(6000);
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request',request=>{
    if (!request.url().startsWith('blob:') && (request.resourceType() === 'media' || /\.(mp4|webm)(\?|$)/i.test(request.url()))) {
      requests.push(request.url().slice(base.length));
    }
  });
  if (mode === 'unavailable') await page.route('**/*.mp4',route=>route.fulfill({status:404,body:''}));
  await page.addInitScript(() => {
    const state = window.introProbe = {opened: false, playing: false, progress: 0, ended: false, history:[]};
    const record = type => state.history.push(type+' '+Math.round(performance.now())+'ms');
    for (const type of ['scroll','pagehide','wheel','hashchange','visibilitychange','cancel','close','waiting','stalled','playing','pause','ended','abort','error']) {
      window.addEventListener(type, ev => {
        if (ev.target.tagName === 'IMG')return;
        record(type+' '+(ev.target.id||ev.target.tagName||'')+' scrollY='+scrollY+' '+(ev.target.currentTime||0));
      },true);
    }
    new MutationObserver(records => {
      if (records.some(r => r.target.id === 'dr-intro' && r.type === 'attributes') ||
          document.querySelector('dialog#dr-intro[open]')) {state.opened = true;record('dialog '+!!document.querySelector('#dr-intro[open]'));}
      for (const r of records) if (r.target.id === 'dr-intro' && r.addedNodes[0]?.tagName === 'IMG') {
        state.pullback = true;
        record('cover');
      }
    }).observe(document, {subtree: true, childList: true, attributes: true, attributeFilter: ['open']});
    for (const event of ['playing', 'timeupdate', 'ended', 'error']) {
      document.addEventListener(event, e => {
        const v = e.target;
        if (!v.matches?.('#dr-intro video')) return;
        state.videoState = [v.networkState,v.readyState,v.buffered.length?v.buffered.end(0):-1,v.webkitDecodedFrameCount,v.getVideoPlaybackQuality?.().totalVideoFrames];
        if (event === 'playing') {
          Object.assign(state, {playing: true, muted: v.muted, inline: v.playsInline,
            src: v.currentSrc, width: v.videoWidth, height: v.videoHeight});
        }
        if (event === 'ended') state.ended = true;
        if (event === 'error' && v.currentSrc) {
          state.error = v.error?.message || v.error?.code;
          state.errorCode = v.error?.code;
        }
        if (v.duration > 0) state.progress = Math.max(state.progress, v.currentTime / v.duration);
      }, true);
    }
  });

  const dialog = page.locator('dialog#dr-intro');
  const snapshot = () => page.evaluate(() => window.introProbe);
  const link = page.locator('a[href="#music"]').first();
  async function usable(timeout = 6000) {
    await dialog.waitFor({state: 'hidden', timeout});
    assert.equal(await page.locator('dialog#dr-intro[open]').count(), 0);
    // An actual local navigation proves neither backdrop nor inert content blocks fans.
    if (mobile) await link.tap();
    else await link.click();
    await page.waitForURL(base + '/#music');
    await page.waitForFunction(() => {
      const rect = document.querySelector('#music')?.getBoundingClientRect();
      return rect && rect.top < innerHeight && rect.bottom > 0;
    });
  }
  async function bypass() {
    await page.waitForLoadState('networkidle');
    const state = await snapshot();
    assert.equal(state.opened, false, 'An intro dialog opened');
    assert.equal(state.playing, false);
    assert.deepEqual(requests, [], 'Unwanted media request');
    await usable();
  }
  try {
    const fragment = mode.startsWith('#') ? mode : '';
    assert.ok((await page.goto(base + '/' + fragment, {waitUntil: 'domcontentloaded'})).ok());
    if (mode === 'reduce' || fragment) {
      await bypass();
    } else if (mode === 'unavailable') {
      await page.waitForLoadState('networkidle');
      await usable();
      assert.ok(requests.length, 'The simulated missing-video path was never exercised');
      assert.equal((await snapshot()).playing, false);
    } else {
      if (engine === 'webkit') {
        // Playwright WebKit on Linux sometimes lacks the H.264 decoder.
        const codec = await page.evaluate(() =>
          document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'));
        if (!codec || mode === 'play') {
          await page.waitForFunction(() => window.introProbe.playing || window.introProbe.errorCode,
            null, {timeout: 5000}).catch(() => {});
          const state = await snapshot();
          if (!state.playing && (!codec || state.errorCode === 4)) {
            await usable();
            assert.deepEqual(errors, []);
            return 'H.264 unavailable, fallback verified';
          }
        }
      }
      await dialog.waitFor({state: 'visible'});
      if (mode === 'escape') await page.keyboard.press('Escape');
      else if (mode === 'skip') await dialog.locator('button').tap();
      else {
        await page.waitForFunction(() => window.introProbe.playing);
        const v = await snapshot();
        assert.ok(v.muted && v.inline && v.src.startsWith('blob:' + base + '/'), JSON.stringify(v));
        assert.ok(v.width > 0 && v.height > 0, 'Expected decoded video frames');
      }
      if (mode === 'play') {
        await dialog.waitFor({state: 'hidden', timeout: 15000});
        const result = await snapshot();
        assert.ok(result.ended || result.progress >= 0.95, 'Intro interrupted early');
        assert.ok(result.pullback, 'Did not reach live artwork');
        assert.equal(result.width, mobile?720:1280);
        assert.deepEqual(requests,[mobile?'/assets/intro/portrait.mp4':'/assets/intro/landscape.mp4']);
        assert.equal(await page.locator('dialog#dr-intro[open]').count(), 0);
        await link.click({trial: true});
        console.log('PLAY', result);
        requests.length = 0;
        await page.reload({waitUntil: 'domcontentloaded'});
        await bypass();
      } else await usable(2000);
    }
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error('DETAIL', await snapshot().catch(() => ({})), requests, errors);
    throw error;
  } finally { await page.close(); }
}

async function diagnose(browser,base) {
  const p=await browser.newPage();
  await p.goto(base+'/#music');
  for (const file of ['landscape.mp4','portrait.mp4']) {
    for(const blob of [false,true]){
      const info=await p.evaluate(async({file,blob})=>{
        const url='/assets/intro/'+file;
        const src=blob?URL.createObjectURL(await (await fetch(url)).blob()):url;
        const v=document.createElement('video');
        v.style='position:fixed;inset:0;width:100%;height:100%;z-index:100';
        v.playsInline=true;v.muted=true;
        document.body.append(v);
        v.src=src;
        const hist=[];
        for(const name of ['playing','waiting','error','ended','stalled'])v.addEventListener(name,()=>hist.push([name,v.currentTime,v.readyState,v.buffered.length?v.buffered.end(0):-1]));
        v.play().catch(err=>hist.push(err.message));
        await new Promise(r=>setTimeout(r,3850));
        hist.push(['final',v.currentTime,v.readyState,v.buffered.length?v.buffered.end(0):-1,v.getVideoPlaybackQuality?.().totalVideoFrames]);
        v.pause();v.remove();
        return JSON.stringify(hist);
      },{file,blob});
      console.log('DIAGNOSTIC',file,blob?'blob':'direct',info);
    }
  }
  await p.close();
}

async function main() {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    await serverCheck(base);
    if (engine === '--server-check') return;
    const playwright = require('playwright');
    const kind = engine === 'chrome' ? 'chromium' : engine;
    assert.ok(['chromium', 'webkit'].includes(kind), 'Use chrome, chromium or webkit');
    browser = await playwright[kind].launch(process.env.BROWSER_PATH
      ? {executablePath: process.env.BROWSER_PATH} : engine === 'chrome' ? {channel: 'chrome'} : {});
    console.log('ENGINE', engine, browser.version());
    let noDecoder = false;
    for (const [mode, mobile] of [['play', false], ['play', true], ['reduce', true],
      ['#albums', false], ['#music', true], ['escape', false], ['skip', true], ['unavailable', true]]) {
      const label = mode + (mobile ? ' phone' : ' desktop');
      if (noDecoder && ['skip', 'escape', 'unavailable'].includes(mode)) {
        console.log('SKIP', label, 'H.264 unavailable');
        continue;
      }
      try {
        const fallback = await test(browser, base, mode, mobile);
        if (fallback) noDecoder = true;
        console.log(fallback ? 'FALLBACK' : 'PASS', label, fallback || '');
      } catch (e) {
        process.exitCode = 1;
        console.error('FAIL', label, e.message);
      }
    }
    if(process.exitCode===1) await diagnose(browser,base);
  } finally {
    await browser?.close();
    server.close();
    server.closeAllConnections();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
