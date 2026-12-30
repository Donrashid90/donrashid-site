// Enhance ordinary watch links, including those built by the catalog search.
(() => {
  const dialog = document.createElement('dialog');
  const youtube = 'https://www.youtube.com/watch?v=';
  const songs = [
    ['lYDPsgbOppM', 'LOWRIDER', '/tracks/lowrider/#watch', '0TvdJK7FJKqg66jjkFLezF'],
    ['Hlk8WS-kBas', '5 STARS IN A ’64', '/videos/#5-stars-in-a-64'],
    ['Y8a1xVIuwHo', 'SCARFACE', '/videos/#scarface'],
    ['w3ZsqvG6zwM', 'NEON TOWN', '/videos/#neon-town'],
    ['10io40izET8', 'WESTCOAST', '/tracks/westcoast/#watch', '1dMnmtUsz13CzO2mCaKzcp'],
    ['Psb3X9nQiO4', 'MIRAGE CODE', '/videos/#mirage-code'],
    ['2sA8HdaUaro', 'WESTBOUND', '/videos/westbound/'],
    ['8FZW1jduibA', 'CHROME AFTER DARK', '/videos/chrome-after-dark/']
  ];
  const trailer = ['9njYzXW_k8o', 'The Sound of the West', '/#subscribe'];
  for (const img of document.querySelectorAll('img[data-cover]')) {
    function fallback() {
      img.removeEventListener('error', fallback);
      img.removeAttribute('data-cover');
      img.classList.add('cover-unavailable');
      img.src = '/assets/pick-your-mood/dr.webp';
    }
    if (img.complete && !img.naturalWidth) fallback();
    else img.addEventListener('error', fallback, {once: true});
  }
  if (!dialog.showModal) return;

  dialog.className = 'feature-player';
  dialog.id = 'lowrider-player';
  dialog.setAttribute('aria-labelledby', 'lowrider-player-title');
  dialog.innerHTML = [
    '<div class="cinema-head">',
      '<div class="cinema-title">',
        '<h2 id="lowrider-player-title" aria-live="polite" aria-atomic="true"></h2>',
        '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>',
        '<select aria-label="Choose video" title="Choose video"></select>',
      '</div>',
      '<button type="button" class="cinema-share" aria-label="Share video" title="Share video">',
        '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 12V2M6.5 5.5 10 2l3.5 3.5M5 8H3v10h14V8h-2"/></svg>',
      '</button>',
      '<button type="button" class="cinema-close" aria-label="Close video" title="Close video" autofocus>',
        '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 4.5 11 11m0-11-11 11"/></svg>',
      '</button>',
    '</div>',
    '<div class="cinema-feedback" role="status"></div>',
    '<input readonly hidden type="url" aria-label="Video link">',
    '<div class="feature-player-frame"></div>',
    '<div class="cinema-actions">',
      '<a data-player-link target="_blank" rel="noopener noreferrer"><span class="cinema-full">Open on </span>YouTube <span aria-hidden="true">↗</span></a>',
      '<a data-player-spotify target="_blank" rel="noopener noreferrer" hidden>Spotify <span aria-hidden="true">↗</span></a>',
      '<div class="cinema-steps">',
        '<button type="button" class="player-previous"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3.5v11L12 9zM13 3.5h2v11h-2z"/></svg></button>',
        '<button type="button" class="player-next"><span class="cinema-next-name"></span><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3.5v11L12 9zM13 3.5h2v11h-2z"/></svg></button>',
      '</div>',
    '</div>'
  ].join('');
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const frame = find('.feature-player-frame');
  const heading = find('h2');
  const picker = find('select');
  const watch = find('[data-player-link]');
  const spotify = find('[data-player-spotify]');
  const previous = find('.player-previous');
  const next = find('.player-next');
  const feedback = find('.cinema-feedback');
  const manualLink = find('input');
  const choices = [...songs, trailer];
  for (const [id, title] of choices) picker.add(new Option(title, id));
  let source, playing, notice, detachPlayer;

  function clearMessage() {
    clearTimeout(notice);
    feedback.textContent = '';
    manualLink.hidden = true;
  }
  function play(clip) {
    if (!clip || (dialog.open && clip === playing)) return;
    clearMessage();
    playing = clip;
    const [id, title, , track] = clip;
    const index = songs.indexOf(clip);
    picker.value = id;
    heading.textContent = title;
    watch.href = youtube + id;
    watch.setAttribute('aria-label', 'Watch ' + title + ' on YouTube in a new tab');
    spotify.hidden = !track;
    if (track) spotify.href = 'https://open.spotify.com/track/' + track;
    else spotify.removeAttribute('href');
    const before = songs[(Math.max(index, 0) + songs.length - 1) % songs.length];
    const after = songs[(index + 1) % songs.length];
    previous.title = 'Previous · ' + before[1];
    previous.setAttribute('aria-label', previous.title);
    next.title = 'Next · ' + after[1];
    next.setAttribute('aria-label', next.title);
    find('.cinema-next-name').textContent = next.title;
    detachPlayer?.();
    detachPlayer = null;
    const video = document.createElement('iframe');
    video.title = title + ' — Don Rashid';
    video.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen; web-share';
    video.allowFullscreen = true;
    video.referrerPolicy = 'strict-origin-when-cross-origin';
    const params = new URLSearchParams({
      autoplay: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin: location.origin
    });
    video.src = 'https://www.youtube-nocookie.com/embed/' + id + '?' + params;
    if (!dialog.open) dialog.showModal();
    frame.replaceChildren(video);
    detachPlayer = window.DRWatch?.attach(video, {auto: true});
    previous.onclick = () => play(before);
    next.onclick = () => play(after);
  }
  for (const link of document.querySelectorAll('a[data-video]')) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.setAttribute('aria-controls', dialog.id);
    if (link.getAttribute('aria-describedby') === 'youtube-target') link.removeAttribute('aria-describedby');
    if (link.hasAttribute('aria-label')) link.setAttribute('aria-label', 'Play ' + link.dataset.video + ' by Don Rashid');
  }
  // Stop the embedded sound when the visitor chooses another service.
  for (const link of [watch, spotify]) link.addEventListener('click', event => {
    if (!event.defaultPrevented && !event.button && !event.metaKey && !event.ctrlKey &&
        !event.altKey && !event.shiftKey) dialog.close();
  });
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[data-video]');
    if (!link || !link.href.startsWith(youtube) || getComputedStyle(dialog).position !== 'fixed') return;
    const clip = choices.find(([id]) => id === new URL(link.href).searchParams.get('v'));
    if (!clip) return;
    source = link;
    play(clip);
    event.preventDefault();
  });
  picker.addEventListener('change', () => play(choices[picker.selectedIndex]));
  find('.cinema-share').addEventListener('click', async () => {
    const current = playing;
    const url = new URL(current[2], 'https://donrashid.com').href;
    clearMessage();
    if (navigator.share) {
      try {
        await navigator.share({title: 'Don Rashid — ' + current[1], url});
        return;
      } catch (error) {
        if (error.name === 'AbortError' || playing !== current) return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      if (playing !== current) return;
      feedback.textContent = 'Link copied';
      notice = setTimeout(clearMessage, 2600);
    } catch {
      if (playing !== current) return;
      manualLink.value = url;
      manualLink.hidden = false;
      feedback.textContent = 'Copy this link';
      manualLink.focus();
      manualLink.select();
    }
  });
  find('.cinema-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  function release() {
    if (dialog.open) return;
    detachPlayer?.();
    detachPlayer = null;
    frame.replaceChildren();
    clearMessage();
    if (source?.isConnected) source.focus({preventScroll: true});
    source = playing = null;
  }
  dialog.addEventListener('close', release);
  window.addEventListener('pagehide', () => {
    if (dialog.open) dialog.close();
    release();
  });
})();
