// Keep the native, privacy-enhanced YouTube embed functional without the API.
// The homepage does not contact the player API until a visitor opens a video.
(() => {
  'use strict';
  let loading;
  function getAPI() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        resolve(window.YT);
        previous?.();
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.onerror = () => {
        script.remove();
        loading = null;
        window.onYouTubeIframeAPIReady = previous;
        reject(new Error('Player events unavailable'));
      };
      document.head.append(script);
    });
    return loading;
  }

  function attach(initial, {auto = false} = {}) {
    const box = initial.parentElement;
    const original = initial.cloneNode(false);
    const panel = document.createElement('div');
    const message = document.createElement('span');
    const retry = document.createElement('button');
    panel.className = 'dr-recovery';
    panel.hidden = true;
    message.setAttribute('role', 'status');
    retry.type = 'button';
    retry.className = 'dr-retry';
    panel.append(message, retry);
    box.after(panel);

    let frame = initial, player, timer, generation = 0, action = '';
    let waiting = auto, ready = false, started = false, loaded = false;
    let resumeAt = 0, playRequested = false;
    function clear() {
      clearTimeout(timer);
      timer = undefined;
      if (document.activeElement === retry && frame.isConnected) frame.focus({preventScroll: true});
      panel.hidden = true;
      message.textContent = '';
      action = '';
    }
    function show(text, button) {
      clearTimeout(timer);
      timer = undefined;
      panel.hidden = false;
      message.textContent = text;
      action = button;
      retry.textContent = button;
      retry.hidden = !button;
    }
    function changed(state) {
      if (state === 1 || state === 2 || state === 0) {
        if (state === 1) started = true;
        waiting = false;
        clear();
      } else if (state === 3) {
        if (action === 'Play') clear();
        waiting = true;
        checkLater();
      }
    }
    // One deadline per buffering period. Never start or restart a paused video.
    function checkLater() {
      if (timer !== undefined || !panel.hidden || !waiting || document.hidden) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (!waiting || !frame.isConnected || document.hidden) return;
        const state = player?.getPlayerState?.();
        if ([0, 1, 2].includes(state)) return changed(state);
        if (!playRequested && ready && (state === -1 || state === 5)) {
          show('Press play to start the video.', 'Play');
        } else if (ready || !loaded) {
          show('Still loading? Try again or open YouTube.', 'Retry');
        }
      }, 10000);
    }
    function onVisibility() {
      if (document.hidden) {
        clearTimeout(timer);
        timer = undefined;
      } else checkLater();
    }
    function failed(code) {
      waiting = false;
      if (code === 101 || code === 150 || code === 153) {
        show('Open this video directly on YouTube.', '');
      } else if (code === 100 || code === 2) {
        show('This video is unavailable.', '');
      } else {
        show('The video couldn’t start.', 'Retry');
      }
    }
    function observe() {
      const token = ++generation;
      const valid = () => token === generation && frame.isConnected;
      frame.addEventListener('load', () => { if (valid()) loaded = true; }, {once: true});
      frame.addEventListener('error', () => { if (valid()) failed(); }, {once: true});
      checkLater();
      getAPI().then(YT => {
        if (!valid()) return;
        player = new YT.Player(frame, {
          events: {
            onReady(event) {
              if (!valid()) return;
              ready = true;
              changed(event.target.getPlayerState());
              checkLater();
            },
            onStateChange(event) { if (valid()) changed(event.data); },
            onAutoplayBlocked() {
              if (!valid() || started || !waiting) return;
              waiting = false;
              if (playRequested) show('Try the YouTube play button or reload the video.', 'Retry');
              else show('Press play to start the video.', 'Play');
            },
            onError(event) { if (valid()) failed(event.data); }
          }
        });
      }).catch(() => {
        // The native controls and the direct link remain available when an
        // extension blocks the API script. Do not guess the playback state.
      });
    }
    function disconnect() {
      generation++;
      try { player?.destroy(); } catch { /* The iframe may already be gone. */ }
      player = null;
    }
    retry.addEventListener('click', () => {
      if (!action || panel.hidden) return;
      const resume = action === 'Play' && ready && player?.playVideo;
      clear();
      waiting = true;
      if (resume) {
        // Deliver the gesture to the current player synchronously, with sound.
        playRequested = true;
        try { player.playVideo(); checkLater(); return; } catch { /* Rebuild below. */ }
      }
      // Only a visitor can reload a stalled frame. Keep the current song and
      // position, and always retain the same privacy-enhanced YouTube host.
      if (started) resumeAt = Math.max(0, Math.floor(player?.getCurrentTime?.() || 0));
      const url = new URL(original.src);
      url.searchParams.set('autoplay', '1');
      if (resumeAt > 0) url.searchParams.set('start', String(resumeAt));
      disconnect();
      playRequested = loaded = ready = started = false;
      frame = original.cloneNode(false);
      frame.loading = 'eager';
      frame.src = url.href;
      box.replaceChildren(frame);
      frame.focus({preventScroll: true});
      observe();
    });
    document.addEventListener('visibilitychange', onVisibility);
    observe();
    return () => {
      waiting = false;
      clear();
      document.removeEventListener('visibilitychange', onVisibility);
      disconnect();
      panel.remove();
    };
  }

  window.DRWatch = {attach};
  // Standalone video pages have their own native play button. Never request
  // playback just because the page or a shared deep link has been opened.
  for (const frame of document.querySelectorAll('figure.video-embed iframe')) {
    if ('IntersectionObserver' in window) {
      const near = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        near.disconnect();
        attach(frame);
      });
      near.observe(frame);
    } else attach(frame);
  }
})();
