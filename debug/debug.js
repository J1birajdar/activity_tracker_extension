import { TrackerApi } from '../shared/api.js';
import {
  escapeHtml,
  formatDuration,
  priorityBadgeClass,
  toLocalDateString
} from '../shared/formatters.js';

const el = {
  backendStatusBadge: document.getElementById('backendStatusBadge'),
  autoRefreshChk: document.getElementById('autoRefreshChk'),
  refreshNowBtn: document.getElementById('refreshNowBtn'),
  openAnalyticsBtn: document.getElementById('openAnalyticsBtn'),
  actionFeedback: document.getElementById('actionFeedback'),
  simStudyBtn: document.getElementById('simStudyBtn'),
  simDistractionBtn: document.getElementById('simDistractionBtn'),
  testNotifBtn: document.getElementById('testNotifBtn'),
  flushQueueBtn: document.getElementById('flushQueueBtn'),
  seedDataBtn: document.getElementById('seedDataBtn'),
  resetDataBtn: document.getElementById('resetDataBtn'),
  jvmSummary: document.getElementById('jvmSummary'),
  javaDebugPre: document.getElementById('javaDebugPre'),
  queueCountBadge: document.getElementById('queueCountBadge'),
  extStatePre: document.getElementById('extStatePre'),
  eventsCountBadge: document.getElementById('eventsCountBadge'),
  eventsTable: document.getElementById('eventsTable'),
  apiLatencyBadge: document.getElementById('apiLatencyBadge'),
  apiTestForm: document.getElementById('apiTestForm'),
  apiPresetSelect: document.getElementById('apiPresetSelect'),
  apiMethodSelect: document.getElementById('apiMethodSelect'),
  apiPathInput: document.getElementById('apiPathInput'),
  apiBodyInput: document.getElementById('apiBodyInput'),
  apiResponsePre: document.getElementById('apiResponsePre')
};

function setFeedback(msg, isError = false) {
  el.actionFeedback.textContent = msg;
  el.actionFeedback.style.color = isError ? 'var(--low)' : 'var(--high)';
}

async function refreshDebugConsole() {
  const storage = await chrome.storage.local.get([
    'activeSession',
    'pendingQueue',
    'backendOnline',
    'trackingPaused',
    'lastLiveSnapshot',
    'localFallbackToday'
  ]).catch(() => ({}));

  const queue = Array.isArray(storage.pendingQueue) ? storage.pendingQueue : [];
  el.queueCountBadge.textContent = `${queue.length}`;
  el.extStatePre.textContent = JSON.stringify({
    backendOnline: storage.backendOnline,
    trackingPaused: storage.trackingPaused,
    pendingQueueCount: queue.length,
    activeSession: storage.activeSession || null,
    lastLiveSnapshot: storage.lastLiveSnapshot || null,
    localFallbackToday: storage.localFallbackToday || null
  }, null, 2);

  try {
    const dbg = await TrackerApi.debugState();
    el.backendStatusBadge.textContent = 'Online';
    el.backendStatusBadge.className = 'badge badge-high';

    const jvm = dbg.jvm || {};
    const jdwpOn = jvm.jdwpArgs && jvm.jdwpArgs !== 'disabled';
    el.jvmSummary.textContent = `PID ${jvm.pid} · JDWP ${jdwpOn ? '5005' : 'OFF'}`;
    el.jvmSummary.className = `badge ${jdwpOn ? 'badge-high' : 'badge-medium'}`;

    el.javaDebugPre.textContent = JSON.stringify({
      port: dbg.port,
      jvm: dbg.jvm,
      settings: dbg.settings,
      liveCurrent: dbg.liveCurrent,
      dbBoxes: dbg.db ? dbg.db.boxes : []
    }, null, 2);

    const events = Array.isArray(dbg.recentEvents) ? dbg.recentEvents : [];
    el.eventsCountBadge.textContent = String(events.length);
    if (events.length === 0) {
      el.eventsTable.innerHTML = '<div class="muted small-txt">No events</div>';
    } else {
      el.eventsTable.innerHTML = events.map((ev) => `
        <div class="evt-row">
          <div class="evt-main">
            <div class="evt-title">${ev.watching ? escapeHtml(ev.mediaTitle || ev.pageTitle) : escapeHtml(ev.domain)}</div>
            <div class="evt-sub">${escapeHtml(ev.date)} ${String(ev.hour).padStart(2, '0')}:00 · ${escapeHtml(ev.domain)}</div>
          </div>
          <span class="badge ${priorityBadgeClass(ev.priority)}">${ev.priority === 'MEDIUM' ? 'MED' : escapeHtml(ev.priority)}</span>
          <strong>${formatDuration(ev.durationSeconds)}</strong>
        </div>
      `).join('');
    }
  } catch {
    el.backendStatusBadge.textContent = 'Offline';
    el.backendStatusBadge.className = 'badge badge-low';
    el.jvmSummary.textContent = 'Offline';
    el.jvmSummary.className = 'badge badge-low';
    el.javaDebugPre.textContent = 'Offline';
    el.eventsTable.innerHTML = '<div class="muted small-txt">Offline</div>';
  }
}

el.simStudyBtn.addEventListener('click', async () => {
  try {
    const now = new Date();
    await TrackerApi.sendHeartbeat({
      url: 'https://www.youtube.com/watch?v=debug-java17',
      domain: 'youtube.com',
      pageTitle: 'Java 17 Tutorial - YouTube',
      mediaTitle: 'Java 17 Streams & Concurrency',
      mediaChannel: 'Java Lab',
      mediaPlatform: 'YouTube',
      watching: true,
      durationSeconds: 180,
      watchSeconds: 180,
      date: toLocalDateString(now),
      hour: now.getHours(),
      timestamp: now.toISOString()
    });
    setFeedback('+3m Study OK');
    await refreshDebugConsole();
  } catch (e) {
    setFeedback(e.message, true);
  }
});

el.simDistractionBtn.addEventListener('click', async () => {
  try {
    const now = new Date();
    const res = await TrackerApi.sendHeartbeat({
      url: 'https://www.netflix.com/watch/debug-show',
      domain: 'netflix.com',
      pageTitle: 'Netflix Show',
      mediaTitle: 'Weekend Episode 1',
      mediaChannel: 'Netflix',
      mediaPlatform: 'Netflix',
      watching: true,
      durationSeconds: 180,
      watchSeconds: 180,
      date: toLocalDateString(now),
      hour: now.getHours(),
      timestamp: now.toISOString()
    });
    setFeedback(`+3m Distract (${(res.triggeredNotifications || []).length} alert)`);
    await refreshDebugConsole();
  } catch (e) {
    setFeedback(e.message, true);
  }
});

el.testNotifBtn.addEventListener('click', async () => {
  try {
    await chrome.notifications.create(`debug-notif-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: 'Activity Tracker',
      message: 'Priority Alert Test',
      priority: 2
    });
    setFeedback('Notified');
  } catch (e) {
    setFeedback(e.message, true);
  }
});

el.flushQueueBtn.addEventListener('click', async () => {
  const res = await chrome.runtime.sendMessage({ type: 'FLUSH_NOW' }).catch(() => null);
  setFeedback(res && res.ok ? 'Flushed' : 'Failed', !(res && res.ok));
  await refreshDebugConsole();
});

el.seedDataBtn.addEventListener('click', async () => {
  try {
    const res = await TrackerApi.debugSeed();
    setFeedback(`Seeded ${res.eventsAdded}`);
    await refreshDebugConsole();
  } catch (e) {
    setFeedback(e.message, true);
  }
});

el.resetDataBtn.addEventListener('click', async () => {
  try {
    await TrackerApi.debugReset();
    await chrome.storage.local.set({ pendingQueue: [], localFallbackToday: null });
    setFeedback('Reset OK');
    await refreshDebugConsole();
  } catch (e) {
    setFeedback(e.message, true);
  }
});

el.apiPresetSelect.addEventListener('change', () => {
  const [method, path] = el.apiPresetSelect.value.split('|');
  el.apiMethodSelect.value = method;
  el.apiPathInput.value = path;
  if (path === '/assistant/ask' && !el.apiBodyInput.value.trim()) {
    el.apiBodyInput.value = JSON.stringify({ question: 'What did I watch today?', date: toLocalDateString() }, null, 2);
  }
});

el.apiTestForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const method = el.apiMethodSelect.value;
  const path = el.apiPathInput.value.trim();
  const rawBody = el.apiBodyInput.value.trim();
  try {
    const res = await TrackerApi.rawRequest(path, method, rawBody ? rawBody : null);
    el.apiLatencyBadge.textContent = `${res.status} · ${res.elapsedMs}ms`;
    el.apiLatencyBadge.className = `badge ${res.ok ? 'badge-high' : 'badge-low'}`;
    el.apiResponsePre.textContent = typeof res.body === 'string'
      ? res.body
      : JSON.stringify(res.body, null, 2);
  } catch (err) {
    el.apiLatencyBadge.textContent = 'ERR';
    el.apiLatencyBadge.className = 'badge badge-low';
    el.apiResponsePre.textContent = err.message;
  }
});

el.refreshNowBtn.addEventListener('click', refreshDebugConsole);
el.openAnalyticsBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('analytics/analytics.html') });
});

setInterval(() => {
  if (el.autoRefreshChk.checked) {
    refreshDebugConsole();
  }
}, 3000);

refreshDebugConsole();
