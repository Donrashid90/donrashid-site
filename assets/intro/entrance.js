/* Category films. A video is only attached for an actual showing. */
(() => {
  'use strict';
  const mode = document.currentScript.dataset.entrance;
  const games = mode === 'games';
  const gateway = mode === 'shop';
  const shop = 'https://shop.donrashid.com/';
  const type = games ? 'games' : 'merch';
  const key = 'dr.' + type + '.film.v1';
  const path = games ? '/media/' : '/assets/intro/';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const navType = performance.getEntriesByType('navigation')[0]?.type;
  const plainClick = e => !e.defaultPrevented && !e.button && !e.metaKey && !e.altKey && !e.shiftKey && !e.ctrlKey;
  let current = null, shown = false;
  const goShop = () => location.replace(shop);
  const offer = () => {
    const net = navigator.connection;
    if (shown || motion.matches || net?.saveData || ['slow-2g','2g','3g'].includes(net?.effectiveType)) return false;
    try { return !sessionStorage.getItem(key); } catch { return true; }
  };
  function play(manual = false, after = null) {
    if (current || (!manual && !offer()) || !window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return false;
    const box = document.createElement('dialog');
    box.id = 'dr-category-film';
    box.setAttribute('aria-label', games ? 'DR Games trailer' : 'Don Rashid merch trailer');
    box.innerHTML = '<video muted playsinline preload="none" disablepictureinpicture aria-hidden="true"></video>' +
      '<button autofocus type="button">Skip intro</button><div class="dr-film-progress" aria-hidden="true"></div>';
    const clip = box.querySelector('video');
    if (!clip.canPlayType('video/mp4; codecs="avc1.640028"')) return false;
    const mobile = matchMedia('(orientation: portrait)').matches;
    const events = new AbortController();
    const opt = {signal:events.signal};
    let clock, stall, started = false, settled = false;
    function release() {
      window.removeEventListener('pagehide',release);
      if (!box.isConnected) return;
      if (box.open) box.close();
      box.remove();
      clip.pause();
      clip.removeAttribute('src');
      clip.load();
      current = null;
    }
    function done(natural = false, leaving = false) {
      if (settled) return;
      settled = true;
      events.abort();
      clearTimeout(clock); clearTimeout(stall); stall = null;
      if (after && !leaving) {
        // Restore an interactive page if Back revives it from the cache.
        window.addEventListener('pagehide',release,{once:true});
        box.classList.add('finished');
        clip.pause();
        setTimeout(release, 1100);
        after();
      } else if (natural && !motion.matches && !document.hidden) {
        box.classList.add('finished');
        setTimeout(release, 230);
      } else release();
    }
    current = () => done(false,true);
    document.body.append(box);
    if (getComputedStyle(box).position !== 'fixed') {release(); return false;}
    try {box.showModal();} catch {release(); return false;}
    const skip = () => done();
    const remember = () => {
      shown = true;
      try {sessionStorage.setItem(key,'1');} catch {}
    };
    const wake = () => {
      clearTimeout(stall); stall = null;
      if (started || settled) return;
      started = true;
      remember();
      box.classList.add('playing');
      clearTimeout(clock);
      clock = setTimeout(skip,6300);
    };
    box.addEventListener('click',()=>{remember();skip();},opt);
    box.addEventListener('cancel',e=>{e.preventDefault();remember();skip();},opt);
    box.addEventListener('close',skip,opt);
    window.addEventListener('pagehide',current,opt);
    window.addEventListener('hashchange',()=>{if(games || gateway || location.hash !== '#merch') done(false,true);},opt);
    motion.addEventListener?.('change',()=>{if (motion.matches) skip();},opt);
    clip.addEventListener('playing',wake,opt);
    clip.addEventListener('waiting',()=>{
      if (!started || stall) return;
      stall = setTimeout(skip,1250);
    },opt);
    clip.addEventListener('ended',()=>done(true),opt);
    clip.addEventListener('error',skip,opt);
    clock = setTimeout(skip,manual ? 4200 : 2100);
    clip.defaultMuted = clip.muted = clip.playsInline = true;
    clip.src = path + type + '-' + (mobile?'portrait':'landscape') + '.mp4';
    try {clip.play()?.catch(skip);} catch {skip();}
    return true;
  }
  function runOnArrival() {
    const explicit = location.hash === '#trailer';
    if (explicit) history.replaceState(history.state,'',location.pathname + location.search);
    if (!explicit && (location.hash || navType === 'back_forward' || (games && scrollY > 0))) {
      if (gateway) goShop();
      return;
    }
    // Background tabs wait until the visitor can actually see the film.
    const start = () => {
      if (!play(explicit,gateway ? goShop : null) && gateway) goShop();
    };
    if (document.hidden && !location.hash && (explicit || offer())) {
      document.addEventListener('visibilitychange',start,{once:true});
    } else start();
  }
  if (gateway) {
    runOnArrival();
    return;
  }
  const replay = document.querySelector('[data-replay-category]');
  if (replay) {
    replay.hidden = false;
    replay.addEventListener('click',e=>{
      if (plainClick(e) && play(true)) e.preventDefault();
    });
  }
  if (games) {
    window.addEventListener('hashchange',()=>{
      if (location.hash === '#trailer' && !current) runOnArrival();
    });
    runOnArrival();
    return;
  }
  // Let the native #merch link scroll and update history underneath the film.
  // Collection and product deep links retain their direct destinations.
  document.addEventListener('click', e=>{
    if (!plainClick(e)) return;
    const link = e.target.closest('a[href]');
    if (!link) return;
    if (link.getAttribute('href') === '#merch') {
      requestAnimationFrame(()=>{ if (location.hash === '#merch') play(); });
    } else if (link.href === shop && !link.target && offer()) {
      if (play(false,()=>location.assign(shop))) e.preventDefault();
    }
  });
  if (location.hash === '#merch' && navType !== 'back_forward' &&
      document.referrer.startsWith(location.origin + '/')) play();
})();
