const API_BASE = 'http://127.0.0.1:48200/api';
const HEARTBEAT_ALARM = 'activity-tracker-heartbeat';
const MAX_PENDING_QUEUE = 1000;

let workQueue = Promise.resolve();
let isBrowserFocused = true;
let isUserIdle = false;

function enqueue(fn) {
  workQueue = workQueue.then(fn).catch((err) => {
    console.warn('[ActivityTracker]', err);
  });
  return workQueue;
}

function getLocalDateIso(ms = Date.now()) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLocalHour(ms = Date.now()) {
  return new Date(ms).getHours();
}

function extractDomain(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return '';
    }
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

async function getState() {
  const data = await chrome.storage.local.get([
    'activeSession',
    'pendingQueue',
    'backendOnline',
    'trackingPaused',
    'lastLiveSnapshot',
    'localFallbackToday'
  ]);
  return {
    activeSession: data.activeSession || null,
    pendingQueue: Array.isArray(data.pendingQueue) ? data.pendingQueue : [],
    backendOnline: Boolean(data.backendOnline),
    trackingPaused: Boolean(data.trackingPaused),
    lastLiveSnapshot: data.lastLiveSnapshot || null,
    localFallbackToday: data.localFallbackToday || null
  };
}

async function setState(patch) {
  await chrome.storage.local.set(patch);
}

async function postJson(path, body, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function dispatchBrowserNotifications(items) {
  if (!Array.isArray(items) || items.length === 0) return;
  for (const item of items) {
    const priorityTag = item.priority === 'HIGH' ? 'High Priority' : (item.priority === 'LOW' ? 'Tip' : 'Alert');
    try {
      await chrome.notifications.create(item.id || `notif-${Date.now()}`, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: `[${priorityTag}] ${item.title || 'Activity Tracker'}`,
        message: item.message || '',
        priority: item.priority === 'HIGH' ? 2 : 1
      });
    } catch (e) {
      console.warn('Notification error:', e);
    }
  }
  await updateActionBadge();
}

async function updateActionBadge() {
  try {
    const state = await getState();
    if (state.trackingPaused) {
      await chrome.action.setBadgeText({ text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ color: '#9c8f6e' });
      return;
    }
    const res = await fetch(`${API_BASE}/summary/today`).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (res) {
      const unread = Number(res.unreadNotifications || 0);
      if (unread > 0) {
        await chrome.action.setBadgeText({ text: String(unread > 99 ? '99+' : unread) });
        await chrome.action.setBadgeBackgroundColor({ color: '#c94f45' });
        return;
      }
      if (res.settings && res.settings.focusModeEnabled) {
        await chrome.action.setBadgeText({ text: 'FOC' });
        await chrome.action.setBadgeBackgroundColor({ color: '#2b8a57' });
        return;
      }
    }
    await chrome.action.setBadgeText({ text: '' });
  } catch {
    // ignore badge update errors
  }
}

async function recordLocalFallback(event) {
  const { localFallbackToday } = await getState();
  const today = event.date;
  let daily = (localFallbackToday && localFallbackToday.date === today)
    ? localFallbackToday
    : {
        date: today,
        totalActiveSeconds: 0,
        totalWatchSeconds: 0,
        domainSeconds: {},
        watchItems: {}
      };
  daily.totalActiveSeconds += event.durationSeconds;
  daily.totalWatchSeconds += event.watchSeconds;
  daily.domainSeconds[event.domain] = (daily.domainSeconds[event.domain] || 0) + event.durationSeconds;
  if (event.watching && event.watchSeconds > 0) {
    const title = event.mediaTitle || event.pageTitle || event.domain;
    const key = `${event.mediaPlatform || event.domain}|${title}`.toLowerCase();
    const existing = daily.watchItems[key] || {
      title,
      platform: event.mediaPlatform || event.domain,
      channel: event.mediaChannel || '',
      watchSeconds: 0
    };
    existing.watchSeconds += event.watchSeconds;
    daily.watchItems[key] = existing;
  }
  await setState({ localFallbackToday: daily });
}

async function flushPendingQueue() {
  const { pendingQueue } = await getState();
  if (!pendingQueue.length) return true;
  try {
    const res = await postJson('/events/batch', { events: pendingQueue }, 4000);
    await setState({ pendingQueue: [], backendOnline: true });
    if (res && res.triggeredNotifications) {
      await dispatchBrowserNotifications(res.triggeredNotifications);
    }
    return true;
  } catch {
    await setState({ backendOnline: false });
    return false;
  }
}

async function sendOrQueueEvent(event) {
  await recordLocalFallback(event);
  try {
    const { pendingQueue } = await getState();
    if (pendingQueue.length > 0) {
      await flushPendingQueue();
    }
    const res = await postJson('/events/heartbeat', event, 2500);
    await setState({ backendOnline: true });
    if (res && res.paused !== undefined) {
      await setState({ trackingPaused: Boolean(res.paused) });
    }
    if (res && res.triggeredNotifications) {
      await dispatchBrowserNotifications(res.triggeredNotifications);
    }
  } catch {
    const { pendingQueue } = await getState();
    const nextQueue = [...pendingQueue, event].slice(-MAX_PENDING_QUEUE);
    await setState({ pendingQueue: nextQueue, backendOnline: false });
  }
}

async function flushActiveSession(nowMs = Date.now()) {
  const state = await getState();
  const session = state.activeSession;
  if (!session || state.trackingPaused) {
    return;
  }

  // Only count time if browser focused OR actively watching/listening to media
  const shouldCount = (isBrowserFocused && !isUserIdle) || session.watching;
  if (!shouldCount) {
    await setState({
      activeSession: { ...session, lastFlushedMs: nowMs }
    });
    return;
  }

  const rawElapsedSec = Math.round((nowMs - (session.lastFlushedMs || nowMs)) / 1000);
  if (rawElapsedSec < 1) {
    return;
  }

  // Clamp elapsed gap so OS sleep/suspend never inflates browser time
  const durationSeconds = Math.min(180, rawElapsedSec);
  const watchSeconds = session.watching ? durationSeconds : 0;

  const event = {
    url: session.url,
    domain: session.domain,
    pageTitle: session.pageTitle || session.domain,
    watching: Boolean(session.watching),
    mediaTitle: session.mediaTitle || '',
    mediaChannel: session.mediaChannel || '',
    mediaPlatform: session.mediaPlatform || '',
    durationSeconds,
    watchSeconds,
    date: getLocalDateIso(nowMs),
    hour: getLocalHour(nowMs),
    timestamp: new Date(nowMs).toISOString()
  };

  await setState({
    activeSession: { ...session, lastFlushedMs: nowMs },
    lastLiveSnapshot: {
      ...event,
      updatedAtMs: nowMs
    }
  });

  await sendOrQueueEvent(event);
}

async function probeTabMedia(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'PING_MEDIA_STATE' });
  } catch {
    return null;
  }
}

async function syncToActiveTab(explicitTab = null) {
  const nowMs = Date.now();
  await flushActiveSession(nowMs);

  let tab = explicitTab;
  if (!tab) {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
    tab = tabs && tabs[0] ? tabs[0] : null;
  }

  if (!tab || !tab.url) {
    await setState({ activeSession: null });
    return;
  }

  const domain = extractDomain(tab.url);
  if (!domain) {
    await setState({ activeSession: null });
    return;
  }

  const media = await probeTabMedia(tab.id);
  const nextSession = {
    tabId: tab.id,
    windowId: tab.windowId,
    url: tab.url,
    domain,
    pageTitle: (media && media.pageTitle) || tab.title || domain,
    watching: Boolean(media && media.watching),
    mediaTitle: (media && media.mediaTitle) || '',
    mediaChannel: (media && media.mediaChannel) || '',
    mediaPlatform: (media && media.mediaPlatform) || '',
    lastFlushedMs: nowMs
  };

  await setState({
    activeSession: nextSession,
    lastLiveSnapshot: {
      ...nextSession,
      updatedAtMs: nowMs
    }
  });
}

function ensureAlarm() {
  chrome.alarms.get(HEARTBEAT_ALARM, (alarm) => {
    if (!alarm) {
      chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 1 });
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.idle.setDetectionInterval(60);
  ensureAlarm();
  enqueue(() => syncToActiveTab());
});

chrome.runtime.onStartup.addListener(() => {
  chrome.idle.setDetectionInterval(60);
  ensureAlarm();
  enqueue(async () => {
    await flushPendingQueue();
    await syncToActiveTab();
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === HEARTBEAT_ALARM) {
    enqueue(async () => {
      await flushActiveSession();
      await flushPendingQueue();
      await updateActionBadge();
    });
  }
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  enqueue(async () => {
    const tab = await chrome.tabs.get(activeInfo.tabId).catch(() => null);
    await syncToActiveTab(tab);
  });
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (!tab.active) return;
  if (changeInfo.url || changeInfo.title || changeInfo.status === 'complete') {
    enqueue(() => syncToActiveTab(tab));
  }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
  enqueue(async () => {
    await flushActiveSession();
    isBrowserFocused = windowId !== chrome.windows.WINDOW_ID_NONE;
    if (isBrowserFocused) {
      await syncToActiveTab();
    }
  });
});

chrome.idle.onStateChanged.addListener((newState) => {
  enqueue(async () => {
    await flushActiveSession();
    isUserIdle = newState !== 'active';
  });
});

chrome.notifications.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('analytics/analytics.html') });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'MEDIA_STATE') {
    enqueue(async () => {
      const senderTab = sender && sender.tab;
      if (!senderTab || !senderTab.active) return;
      const nowMs = Date.now();
      await flushActiveSession(nowMs);
      const p = message.payload || {};
      const domain = extractDomain(p.url || senderTab.url || '');
      if (!domain) return;
      const nextSession = {
        tabId: senderTab.id,
        windowId: senderTab.windowId,
        url: p.url || senderTab.url,
        domain,
        pageTitle: p.pageTitle || senderTab.title || domain,
        watching: Boolean(p.watching),
        mediaTitle: p.mediaTitle || '',
        mediaChannel: p.mediaChannel || '',
        mediaPlatform: p.mediaPlatform || '',
        lastFlushedMs: nowMs
      };
      await setState({
        activeSession: nextSession,
        lastLiveSnapshot: {
          ...nextSession,
          updatedAtMs: nowMs
        }
      });
    });
    return false;
  }

  if (message.type === 'FLUSH_NOW') {
    enqueue(async () => {
      await flushActiveSession();
      await flushPendingQueue();
      await updateActionBadge();
      const state = await getState();
      sendResponse({ ok: true, state });
    });
    return true;
  }

  if (message.type === 'SET_PAUSED') {
    enqueue(async () => {
      const paused = Boolean(message.paused);
      await flushActiveSession();
      await setState({ trackingPaused: paused });
      try {
        await postJson('/settings', { trackingPaused: paused });
      } catch {
        // Offline ok; local paused state still honors immediately
      }
      await updateActionBadge();
      sendResponse({ ok: true, trackingPaused: paused });
    });
    return true;
  }

  return false;
});

ensureAlarm();
