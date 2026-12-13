export const API_BASE = 'http://127.0.0.1:48200/api';

async function request(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 3500);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText || `HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return await res.json();
    }
    return await res.text();
  } finally {
    clearTimeout(timeout);
  }
}

export const TrackerApi = {
  health: () => request('/health'),
  todaySummary: () => request('/summary/today'),
  recentWatch: (date) => request(`/watch/recent?date=${encodeURIComponent(date || '')}`),
  calendarMonth: (month) => request(`/analytics/calendar?month=${encodeURIComponent(month)}`),
  analyticsDate: (date) => request(`/analytics/date?date=${encodeURIComponent(date)}`),
  analyticsRange: (start, end) => request(`/analytics/range?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`),
  exportCsvUrl: (month) => `${API_BASE}/analytics/export?month=${encodeURIComponent(month)}`,
  getRules: () => request('/rules'),
  saveRule: (rule) => request('/rules', { method: 'POST', body: JSON.stringify(rule) }),
  deleteRule: (id) => request(`/rules?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getNotifications: (unreadOnly = false) => request(`/notifications?unreadOnly=${unreadOnly}`),
  ackNotifications: (payload) => request('/notifications/ack', { method: 'POST', body: JSON.stringify(payload) }),
  getInsights: (date) => request(`/assistant/insights?date=${encodeURIComponent(date || '')}`),
  askAssistant: (question, date) => request('/assistant/ask', {
    method: 'POST',
    body: JSON.stringify({ question, date })
  }),
  getSettings: () => request('/settings'),
  saveSettings: (settings) => request('/settings', { method: 'POST', body: JSON.stringify(settings) }),
  getDbStats: () => request('/db/stats'),
  sendHeartbeat: (event) => request('/events/heartbeat', { method: 'POST', body: JSON.stringify(event) }),
  debugState: () => request('/debug/state'),
  debugSeed: () => request('/debug/seed', { method: 'POST', body: '{}' }),
  debugReset: () => request('/debug/reset', { method: 'POST', body: '{}' }),
  rawRequest: async (path, method = 'GET', bodyObj = null) => {
    const start = performance.now();
    const opts = { method };
    if (bodyObj !== null && method !== 'GET' && method !== 'DELETE') {
      opts.body = typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj);
    }
    const res = await fetch(`${API_BASE}${path}`, {
      ...opts,
      headers: { 'Content-Type': 'application/json' }
    });
    const elapsedMs = Math.round(performance.now() - start);
    const text = await res.text();
    let parsed = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // keep raw text (e.g. CSV)
    }
    return { ok: res.ok, status: res.status, elapsedMs, body: parsed };
  }
};
