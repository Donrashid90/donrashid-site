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
  header.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = link.origin === location.origin && link.pathname === location.pathname &&
      link.hash && document.getElementById(link.hash.slice(1));
    closeNavigation(!target && nav.contains(link));
    if (target) target.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing) closeNavigation(true);
  });
  document.addEventListener('pointerdown', (event) => {
    if (!header.contains(event.target)) closeNavigation();
  });
  document.addEventListener('focusin', (event) => {
    if (!header.contains(event.target)) closeNavigation();
  });
  window.addEventListener('hashchange', () => closeNavigation());
  window.addEventListener('pagehide', () => closeNavigation());
  narrow.addEventListener?.('change', event => {
    const active = document.activeElement;
    closeNavigation();
    if (event.matches && nav.contains(active)) {
      menu.focus({preventScroll: true});
    } else if (!event.matches && active === menu) {
      const destination = nav.querySelector('a[aria-current]:not(.dr-contact)') || nav.querySelector('a');
      destination?.focus({preventScroll: true});
    }
  });

  menu.hidden = false;
  document.documentElement.classList.add('dr-nav-ready');
  if ('ResizeObserver' in window) {
    // Account for text zoom, safe areas and a wrapping desktop navigation.
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--dr-header-height', header.offsetHeight + 'px');
    }).observe(header);
  }

  if (document.body.classList.contains('dr-home')) {
    const links = [...nav.querySelectorAll('a[href^="#"], a[href^="/#"]')];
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
    // Filtering the playlists or opening a size guide can move sections without scrolling.
    if ('ResizeObserver' in window) new ResizeObserver(scheduleHighlight).observe(document.body);
    scheduleHighlight();
  }
}

// Keep the source visible and selectable when clipboard access is unavailable.
for (const button of document.querySelectorAll('button[data-copy]')) {
  const source = document.getElementById(button.dataset.copy);
  const status = button.nextElementSibling;
  if (!source || !status || !navigator.clipboard?.writeText) continue;
  let timer;
  button.hidden = false;
  button.addEventListener('click', async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(source.textContent.trim());
      status.textContent = button.dataset.success;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(source);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Text selected. Use Copy to save it.';
    }
    timer = setTimeout(() => { status.textContent = ''; }, 4000);
  });
}

// Shared visitor-statistics loader for official Don Rashid artist pages.
// Analytics stays disabled until the public Cloudflare site token is set
// in /analytics.js. This does not load analytics on separate game sites.
const layoutCheck = window.self !== window.top &&
  document.referrer.startsWith(location.origin + '/checks/responsive.html');
if (!layoutCheck && (location.hostname === 'donrashid.com' || location.hostname === 'www.donrashid.com')) {
  const analyticsLoader = document.createElement('script');
  analyticsLoader.src = '/analytics.js';
  analyticsLoader.defer = true;
  document.head.appendChild(analyticsLoader);
}
