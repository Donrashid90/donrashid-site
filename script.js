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
