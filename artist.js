// Loaded with defer. The full link list stays available if enhancement fails.
const header = document.querySelector('.dr-header');
const menu = header?.querySelector('.dr-menu');
const nav = header?.querySelector('.dr-nav');

if (menu && nav) {
  const narrow = window.matchMedia('(max-width: 960px)');
  const expanded = () => menu.getAttribute('aria-expanded') === 'true';
  function closeNavigation(restoreFocus = false) {
    if (!expanded()) return;
    menu.setAttribute('aria-expanded', 'false');
    if (restoreFocus) menu.focus({ preventScroll: true });
  }

  menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', String(!expanded()));
  });
  nav.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = link.pathname === location.pathname && document.getElementById(link.hash.slice(1));
    closeNavigation(!target);
    if (target) target.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeNavigation(true);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!header.contains(event.target)) closeNavigation();
  });
  document.addEventListener('focusin', (event) => {
    if (!header.contains(event.target)) closeNavigation();
  });
  window.addEventListener('pagehide', () => closeNavigation());
  narrow.addEventListener?.('change', () => closeNavigation());

  menu.hidden = false;
  document.documentElement.classList.add('dr-nav-ready');
  if ('ResizeObserver' in window) {
    // Account for text zoom, safe areas and a wrapping desktop navigation.
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--dr-header-height', header.offsetHeight + 'px');
    }).observe(header);
  }

  if (document.body.classList.contains('dr-home')) {
    const links = [...nav.querySelectorAll('a[href^="/#"]')];
    const sections = links.map(link => document.getElementById(link.hash.slice(1)));
    let scheduled = false;
    function highlightSection() {
      scheduled = false;
      const line = header.getBoundingClientRect().bottom + 48;
      const current = sections.findIndex(section => {
        if (!section) return false;
        const bounds = section.getBoundingClientRect();
        return bounds.top <= line && bounds.bottom > line;
      });
      links.forEach((link, index) => {
        if (index === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
    function scheduleHighlight() {
      if (!scheduled) requestAnimationFrame(highlightSection);
      scheduled = true;
    }
    window.addEventListener('scroll', scheduleHighlight, { passive: true });
    window.addEventListener('resize', scheduleHighlight);
    window.addEventListener('pageshow', scheduleHighlight);
    scheduleHighlight();
  }
}

// Shared visitor-statistics loader for official Don Rashid artist pages.
// Analytics stays disabled until the public Cloudflare site token is set
// in /analytics.js. This does not load analytics on separate game sites.
if (location.hostname === 'donrashid.com' || location.hostname === 'www.donrashid.com') {
  const analyticsLoader = document.createElement('script');
  analyticsLoader.src = '/analytics.js';
  analyticsLoader.defer = true;
  document.head.appendChild(analyticsLoader);
}
