const revealItems = document.querySelectorAll('[data-reveal]');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reducedMotion && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.06 });

  revealItems.forEach((item) => {
    item.classList.add('dr-reveal');
    observer.observe(item);
  });
}

const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// Night Run and Arcade share this full-height navigation.
const menuButton = document.querySelector('.site-header .menu-toggle');
const siteNav = document.getElementById('site-nav');
if (menuButton && siteNav) {
  const mobile = window.matchMedia('(max-width: 820px)');
  const background = document.querySelectorAll('body > main, body > footer, body > .skip-link');
  const setMenu = (open) => {
    siteNav.classList.toggle('open', open);
    menuButton.classList.toggle('active', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    document.body.classList.toggle('menu-open', open);
    for (const region of background) region.inert = open;
    siteNav.inert = mobile.matches && !open;
    if (open) siteNav.scrollTop = 0;
  };
  const closeMenu = () => {
    if (!siteNav.classList.contains('open')) return;
    setMenu(false);
    if (mobile.matches) menuButton.focus({preventScroll: true});
  };
  menuButton.addEventListener('click', () => setMenu(!siteNav.classList.contains('open')));
  siteNav.addEventListener('click', event => {
    if (event.target.closest('a')) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) closeMenu();
  });
  mobile.addEventListener('change', () => {
    if (mobile.matches && siteNav.contains(document.activeElement)) menuButton.focus({preventScroll: true});
    setMenu(false);
  });
  window.addEventListener('pagehide', closeMenu);
  setMenu(false);
}

if (document.body.classList.contains('dr-home')) {
  // Links remain usable without scripts, modal support or an embedded player.
  const player = document.querySelector('.feature-player');
  if (player?.querySelector('.player-next') && typeof player.showModal === 'function') {
    const frame = player.querySelector('.feature-player-frame');
    const title = player.querySelector('h2');
    const fallback = player.querySelector('[data-player-link]');
    const spotify = player.querySelector('[data-player-spotify]');
    const next = player.querySelector('.player-next');
    const nextTitle = player.querySelector('[data-next-title]');
    // Only cycle through music videos already embedded on the artist's site.
    // Opening the trailer offers Lowrider next, but never interrupts a music run.
    const clips = [
      {id: 'lYDPsgbOppM', name: 'LOWRIDER', track: '0TvdJK7FJKqg66jjkFLezF'},
      {id: '10io40izET8', name: 'WESTCOAST', track: '1dMnmtUsz13CzO2mCaKzcp'},
      {id: '2sA8HdaUaro', name: 'WESTBOUND'},
      {id: '8FZW1jduibA', name: 'CHROME AFTER DARK'}
    ];
    let source, upcoming;

    function play(id, name) {
      const index = clips.findIndex(clip => clip.id === id);
      const track = clips[index]?.track;
      upcoming = clips[(index + 1) % clips.length];
      title.textContent = name;
      fallback.href = 'https://www.youtube.com/watch?v=' + id;
      fallback.setAttribute('aria-label', 'Watch on YouTube, ' + name + ' (opens in a new tab)');
      spotify.hidden = !track;
      if (track) {
        spotify.href = 'https://open.spotify.com/track/' + track;
        spotify.setAttribute('aria-label', 'Listen to ' + name + ' on Spotify in a new tab');
      } else {
        spotify.removeAttribute('href');
        spotify.removeAttribute('aria-label');
      }
      nextTitle.textContent = ' · ' + upcoming.name;
      next.setAttribute('aria-label', 'Next · ' + upcoming.name);

      const video = document.createElement('iframe');
      video.title = name + ' — Don Rashid';
      video.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      video.allowFullscreen = true;
      video.referrerPolicy = 'strict-origin-when-cross-origin';
      video.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1';
      if (!player.open) player.showModal();
      frame.replaceChildren(video);
    }

    next.addEventListener('click', () => {
      if (player.open && upcoming) play(upcoming.id, upcoming.name);
    });

    for (const link of document.querySelectorAll('a[data-video]')) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', player.id);
      link.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const id = new URL(link.href).searchParams.get('v');
        if (!/^[\w-]{11}$/.test(id || '')) return;

        source = link;
        play(id, source.dataset.video);
        event.preventDefault();
      });
    }

    player.addEventListener('click', (event) => {
      if (event.target !== player) return;
      const rect = player.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) player.close();
    });
    player.addEventListener('close', () => {
      // A queued close from the previous clip must not remove a newly opened one.
      if (player.open) return;
      frame.replaceChildren();
      source?.focus({ preventScroll: true });
      source = null;
      upcoming = null;
    });
    window.addEventListener('pagehide', () => {
      if (player.open) player.close();
    });
  }

  const tools = document.querySelector('.mood-tools');
  if (tools) {
    const filters = [...tools.querySelectorAll('[data-mood]')];
    const covers = [...document.querySelectorAll('#mood-results [data-vibe]')];
    const status = tools.querySelector('.mood-count');
    const selectMood = (choice) => {
      const selected = choice.dataset.mood;
      let visible = 0;
      for (const cover of covers) {
        cover.hidden = selected !== 'all' && cover.dataset.vibe !== selected;
        if (!cover.hidden) visible++;
      }
      for (const filter of filters) filter.setAttribute('aria-pressed', String(filter === choice));
      status.textContent = visible + (visible === 1 ? ' playlist' : ' playlists');
    };
    function restoreMood() {
      const mood = new URL(location.href).searchParams.get('mood');
      const choice = filters.find(button => button.dataset.mood === mood) || filters[0];
      if (choice.getAttribute('aria-pressed') !== 'true') selectMood(choice);
    }
    for (const filter of filters) filter.addEventListener('click', () => {
      selectMood(filter);
      const url = new URL(location.href);
      if (filter.dataset.mood === 'all') url.searchParams.delete('mood');
      else url.searchParams.set('mood', filter.dataset.mood);
      url.hash = 'playlists';
      // Keep a shareable URL without scrolling the board or adding a Back step for every tap.
      try { history.replaceState(history.state, '', url); } catch { /* Filtering works without history. */ }
    });
    window.addEventListener('popstate', restoreMood);
    window.addEventListener('pageshow', restoreMood);
    restoreMood();
    tools.hidden = false;
  }
}
