(() => {
  if (window.__jyotiActivityTrackerInjected) return;
  window.__jyotiActivityTrackerInjected = true;

  let lastSerialized = '';

  function detectPlatform(host) {
    const h = (host || '').toLowerCase();
    if (h.includes('youtube.com')) return 'YouTube';
    if (h.includes('youtu.be')) return 'YouTube';
    if (h.includes('netflix.com')) return 'Netflix';
    if (h.includes('twitch.tv')) return 'Twitch';
    if (h.includes('udemy.com')) return 'Udemy';
    if (h.includes('coursera.org')) return 'Coursera';
    if (h.includes('vimeo.com')) return 'Vimeo';
    if (h.includes('hotstar.com')) return 'Hotstar';
    if (h.includes('primevideo.com')) return 'Prime Video';
    return h.replace(/^www\./, '');
  }

  function cleanTitle(raw) {
    return (raw || '')
      .replace(/^\(\d+\)\s*/, '')
      .replace(/\s*-\s*YouTube$/i, '')
      .replace(/\s*\|\s*Udemy$/i, '')
      .replace(/\s*\|\s*Coursera$/i, '')
      .replace(/\s*-\s*Netflix$/i, '')
      .replace(/\s*-\s*Twitch$/i, '')
      .trim();
  }

  function queryFirstText(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent && el.textContent.trim()) {
        return el.textContent.trim();
      }
    }
    return '';
  }

  function extractMediaMetadata(activeEl) {
    const host = location.hostname || '';
    const platform = detectPlatform(host);
    let title = '';
    let channel = '';

    if (host.includes('youtube.com')) {
      title = queryFirstText([
        'ytd-watch-metadata h1 yt-formatted-string',
        '#title h1 yt-formatted-string',
        'h1.ytd-watch-metadata',
        '#info-contents h1'
      ]);
      channel = queryFirstText([
        '#owner #channel-name yt-formatted-string a',
        'ytd-watch-metadata #channel-name a',
        '#upload-info #channel-name a'
      ]);
    } else if (host.includes('udemy.com')) {
      title = queryFirstText(['[data-purpose="course-header-title"]', 'h1']);
      channel = 'Udemy Course';
    } else if (host.includes('coursera.org')) {
      title = queryFirstText(['h1', '[data-e2e="item-title"]']);
      channel = 'Coursera';
    } else if (host.includes('twitch.tv')) {
      title = queryFirstText(['[data-a-target="stream-title"]', 'h2[data-a-target="stream-title"]']);
      channel = queryFirstText(['h1.tw-title', '[data-a-target="user-channel-header-item"]']);
    }

    if (!title && activeEl) {
      title = activeEl.getAttribute('aria-label') || activeEl.getAttribute('title') || '';
    }
    if (!title) {
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle && ogTitle.content) {
        title = ogTitle.content;
      }
    }
    if (!title) {
      title = document.title;
    }
    if (!channel) {
      const authorMeta = document.querySelector('meta[name="author"]');
      if (authorMeta && authorMeta.content) {
        channel = authorMeta.content;
      }
    }

    return {
      mediaTitle: cleanTitle(title) || cleanTitle(document.title),
      mediaChannel: channel.trim(),
      mediaPlatform: platform
    };
  }

  function getMediaSnapshot() {
    const mediaElements = Array.from(document.querySelectorAll('video, audio'));
    let activeEl = null;
    for (const el of mediaElements) {
      if (!el.paused && !el.ended && el.readyState >= 2) {
        activeEl = el;
        break;
      }
    }

    const watching = Boolean(activeEl) && (document.visibilityState === 'visible' || activeEl.tagName === 'AUDIO');
    const meta = extractMediaMetadata(activeEl);
    return {
      watching,
      mediaTitle: watching ? meta.mediaTitle : '',
      mediaChannel: watching ? meta.mediaChannel : '',
      mediaPlatform: watching ? meta.mediaPlatform : '',
      pageTitle: cleanTitle(document.title) || document.title || location.hostname,
      url: location.href
    };
  }

  function notifyBackground(force = false) {
    try {
      const snap = getMediaSnapshot();
      const key = `${snap.watching}|${snap.mediaTitle}|${snap.mediaChannel}|${snap.url}`;
      if (!force && key === lastSerialized && !snap.watching) {
        return;
      }
      lastSerialized = key;
      chrome.runtime.sendMessage({
        type: 'MEDIA_STATE',
        payload: snap
      }).catch(() => {});
    } catch (_) {
      // Extension context may be invalidated during reload
    }
  }

  document.addEventListener('play', () => notifyBackground(true), true);
  document.addEventListener('pause', () => notifyBackground(true), true);
  document.addEventListener('ended', () => notifyBackground(true), true);
  document.addEventListener('visibilitychange', () => notifyBackground(true));
  window.addEventListener('yt-navigate-finish', () => setTimeout(() => notifyBackground(true), 450));
  window.addEventListener('popstate', () => setTimeout(() => notifyBackground(true), 300));

  setInterval(() => {
    const snap = getMediaSnapshot();
    if (snap.watching) {
      notifyBackground(true);
    }
  }, 5000);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message && message.type === 'PING_MEDIA_STATE') {
      sendResponse(getMediaSnapshot());
      return true;
    }
    return false;
  });

  setTimeout(() => notifyBackground(true), 800);
})();
