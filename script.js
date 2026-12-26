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

if (document.body.classList.contains('dr-home')) {
  // Links remain usable without scripts, modal support or an embedded player.
  const player = document.querySelector('.feature-player');
  if (player && typeof player.showModal === 'function') {
    const frame = player.querySelector('.feature-player-frame');
    const title = player.querySelector('h2');
    const fallback = player.querySelector('[data-player-link]');
    let source;

    for (const link of document.querySelectorAll('a[data-video]')) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.setAttribute('aria-controls', player.id);
      link.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const id = new URL(link.href).searchParams.get('v');
        if (!/^[\w-]{11}$/.test(id || '')) return;

        source = link;
        fallback.href = source.href;
        title.textContent = source.dataset.video;
        const video = document.createElement('iframe');
        video.title = title.textContent + ' — Don Rashid';
        video.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        video.allowFullscreen = true;
        video.referrerPolicy = 'strict-origin-when-cross-origin';
        video.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1';
        player.showModal();
        event.preventDefault();
        frame.replaceChildren(video);
      });
    }

    player.addEventListener('click', (event) => {
      if (event.target !== player) return;
      const rect = player.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) player.close();
    });
    player.addEventListener('close', () => {
      frame.replaceChildren();
      source?.focus({ preventScroll: true });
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
    for (const filter of filters) filter.addEventListener('click', () => selectMood(filter));
    tools.hidden = false;
  }

  const copy = document.querySelector('.copy-email');
  const contact = document.querySelector('.contact-link');
  if (copy && contact && navigator.clipboard?.writeText) {
    const status = document.querySelector('.copy-status');
    let timer;
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(contact.textContent.trim());
        status.textContent = 'Email copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(contact);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = 'Address selected. Use Copy to save it.';
      }
      timer = setTimeout(() => { status.textContent = ''; }, 4000);
    });
  }
}
