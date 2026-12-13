import { TrackerApi } from '../shared/api.js';
import {
  escapeHtml,
  formatDuration,
  priorityBadgeClass,
  toLocalDateString,
  categoryLabel
} from '../shared/formatters.js';

const el = {
  connStatus: document.getElementById('connStatus'),
  connText: document.getElementById('connText'),
  focusToggleBtn: document.getElementById('focusToggleBtn'),
  pauseToggleBtn: document.getElementById('pauseToggleBtn'),
  openAnalyticsTopBtn: document.getElementById('openAnalyticsTopBtn'),
  openAnalyticsFooterBtn: document.getElementById('openAnalyticsFooterBtn'),
  openDebugBtn: document.getElementById('openDebugBtn'),
  offlineBanner: document.getElementById('offlineBanner'),
  livePulse: document.getElementById('livePulse'),
  liveWave: document.getElementById('liveWave'),
  livePriorityBadge: document.getElementById('livePriorityBadge'),
  liveTitle: document.getElementById('liveTitle'),
  liveSubtitle: document.getElementById('liveSubtitle'),
  notifCountPill: document.getElementById('notifCountPill'),
  scoreRingFill: document.getElementById('scoreRingFill'),
  focusScoreVal: document.getElementById('focusScoreVal'),
  todayActiveVal: document.getElementById('todayActiveVal'),
  todayWatchVal: document.getElementById('todayWatchVal'),
  todayHighVal: document.getElementById('todayHighVal'),
  goalProgressText: document.getElementById('goalProgressText'),
  goalFill: document.getElementById('goalFill'),
  priorityMixLegend: document.getElementById('priorityMixLegend'),
  barHigh: document.getElementById('barHigh'),
  barMedium: document.getElementById('barMedium'),
  barLow: document.getElementById('barLow'),
  watchCountBadge: document.getElementById('watchCountBadge'),
  watchList: document.getElementById('watchList'),
  topDomainsList: document.getElementById('topDomainsList'),
  notificationsList: document.getElementById('notificationsList'),
  ackAllBtn: document.getElementById('ackAllBtn'),
  suggestionsList: document.getElementById('suggestionsList'),
  chatMessages: document.getElementById('chatMessages'),
  assistantForm: document.getElementById('assistantForm'),
  assistantInput: document.getElementById('assistantInput'),
  ruleForm: document.getElementById('ruleForm'),
  rulePattern: document.getElementById('rulePattern'),
  rulePriority: document.getElementById('rulePriority'),
  ruleCategory: document.getElementById('ruleCategory'),
  ruleLimit: document.getElementById('ruleLimit'),
  settingsForm: document.getElementById('settingsForm'),
  setHighGoal: document.getElementById('setHighGoal'),
  setLowLimit: document.getElementById('setLowLimit'),
  setWatchAlert: document.getElementById('setWatchAlert'),
  setBreakAlert: document.getElementById('setBreakAlert'),
  setNotifEnabled: document.getElementById('setNotifEnabled'),
  rulesCountBadge: document.getElementById('rulesCountBadge'),
  rulesList: document.getElementById('rulesList')
};

let currentSettings = null;

function openAnalyticsPage() {
  chrome.tabs.create({ url: chrome.runtime.getURL('analytics/analytics.html') });
}

function openDebugPage() {
  chrome.tabs.create({ url: chrome.runtime.getURL('debug/debug.html') });
}

function switchTab(tabName) {
  document.querySelectorAll('.seg-tab').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
  });
}

document.querySelectorAll('.seg-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.querySelectorAll('.prio-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    el.rulePriority.value = btn.dataset.p;
    document.querySelectorAll('.prio-pill').forEach((p) => {
      p.classList.toggle('is-active', p === btn);
    });
  });
});

el.openAnalyticsTopBtn.addEventListener('click', openAnalyticsPage);
el.openAnalyticsFooterBtn.addEventListener('click', openAnalyticsPage);
el.openDebugBtn.addEventListener('click', openDebugPage);

function updateConnectionUi(online, queueSize = 0) {
  el.connStatus.classList.toggle('online', online);
  el.connStatus.classList.toggle('offline', !online);
  el.connText.textContent = online ? 'Online' : (queueSize > 0 ? `Queued (${queueSize})` : 'Offline');
  el.offlineBanner.classList.toggle('hidden', online);
}

function renderLiveActivity(liveSnap, serverLive) {
  const item = serverLive || liveSnap;
  if (!item || !item.domain) {
    el.livePulse.classList.remove('hidden');
    el.liveWave.classList.add('hidden');
    el.liveTitle.textContent = 'Ready';
    el.liveSubtitle.textContent = 'Idle';
    el.livePriorityBadge.textContent = 'IDLE';
    el.livePriorityBadge.className = 'badge badge-neutral';
    return;
  }

  if (!el.rulePattern.value) {
    el.rulePattern.value = item.domain;
  }

  const watching = Boolean(item.watching);
  el.livePulse.classList.toggle('hidden', watching);
  el.liveWave.classList.toggle('hidden', !watching);

  el.liveTitle.textContent = watching
    ? (item.mediaTitle || item.pageTitle || item.domain)
    : (item.pageTitle || item.domain);

  el.liveSubtitle.textContent = watching
    ? `${item.mediaPlatform || item.domain}${item.mediaChannel ? ` · ${item.mediaChannel}` : ''}`
    : item.domain;

  const priority = (serverLive && serverLive.priority) || 'MEDIUM';
  el.livePriorityBadge.textContent = priority === 'MEDIUM' ? 'MED' : priority;
  el.livePriorityBadge.className = `badge ${priorityBadgeClass(priority)}`;
}

function renderTodayOverview(summary) {
  const score = Math.max(0, Math.min(100, Number(summary.focusScore) || 0));
  const circumference = 251.2;
  const offset = circumference - (score / 100) * circumference;
  el.scoreRingFill.style.strokeDashoffset = String(offset);
  el.scoreRingFill.style.stroke = score >= 70 ? 'var(--high)' : (score >= 45 ? 'var(--accent)' : 'var(--low)');
  el.focusScoreVal.textContent = String(score);

  el.todayActiveVal.textContent = formatDuration(summary.totalActiveSeconds || 0);
  el.todayWatchVal.textContent = formatDuration(summary.totalWatchSeconds || 0);
  el.todayHighVal.textContent = formatDuration(summary.highPrioritySeconds || 0);

  const goalMin = (summary.settings && summary.settings.dailyHighPriorityGoalMinutes) || 120;
  const highSec = Number(summary.highPrioritySeconds) || 0;
  const goalPct = Math.min(100, Math.round((highSec / (goalMin * 60)) * 100));
  el.goalProgressText.textContent = `${formatDuration(highSec)} / ${goalMin}m`;
  el.goalFill.style.width = `${goalPct}%`;

  const med = Number(summary.mediumPrioritySeconds) || 0;
  const low = Number(summary.lowPrioritySeconds) || 0;
  const total = highSec + med + low;
  const pctHigh = total > 0 ? Math.round((highSec / total) * 100) : 0;
  const pctMed = total > 0 ? Math.round((med / total) * 100) : 0;
  const pctLow = total > 0 ? Math.max(0, 100 - pctHigh - pctMed) : 0;

  el.barHigh.style.width = `${pctHigh}%`;
  el.barMedium.style.width = `${pctMed}%`;
  el.barLow.style.width = `${pctLow}%`;
  el.priorityMixLegend.textContent = `${pctHigh}% · ${pctMed}% · ${pctLow}%`;

  const watchItems = Array.isArray(summary.watchList) ? summary.watchList : [];
  el.watchCountBadge.textContent = String(watchItems.length);
  if (watchItems.length === 0) {
    el.watchList.innerHTML = `<div class="empty-note">No watch data</div>`;
  } else {
    el.watchList.innerHTML = watchItems.slice(0, 4).map((w) => `
      <div class="list-row">
        <div class="list-row-main">
          <div class="list-row-title" title="${escapeHtml(w.title)}">${escapeHtml(w.title)}</div>
          <div class="list-row-sub">${escapeHtml(w.platform || w.domain)}</div>
        </div>
        <div class="list-row-right">
          <span class="badge ${priorityBadgeClass(w.priority)}">${w.priority === 'MEDIUM' ? 'MED' : escapeHtml(w.priority || 'MED')}</span>
          <span class="duration-tag">${formatDuration(w.watchSeconds)}</span>
        </div>
      </div>
    `).join('');
  }

  const domains = Array.isArray(summary.topDomains) ? summary.topDomains : [];
  if (domains.length === 0) {
    el.topDomainsList.innerHTML = `<div class="empty-note">No sites yet</div>`;
  } else {
    const maxSec = Math.max(1, ...domains.map((d) => Number(d.seconds) || 0));
    el.topDomainsList.innerHTML = domains.slice(0, 5).map((d) => {
      const pct = Math.round(((Number(d.seconds) || 0) / maxSec) * 100);
      return `
        <div class="list-row">
          <div class="row-fill-bg" style="width:${pct}%"></div>
          <div class="list-row-main">
            <div class="list-row-title">${escapeHtml(d.domain)}</div>
          </div>
          <div class="list-row-right">
            <span class="duration-tag">${formatDuration(d.seconds)}</span>
            <button class="btn btn-xs quick-rule-btn" data-domain="${escapeHtml(d.domain)}" title="Set Rule">+</button>
          </div>
        </div>
      `;
    }).join('');
    el.topDomainsList.querySelectorAll('.quick-rule-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        el.rulePattern.value = btn.dataset.domain;
        switchTab('rules');
      });
    });
  }
}

function renderNotifications(notifs) {
  const unread = notifs.filter((n) => !n.acknowledged);
  el.notifCountPill.textContent = String(unread.length);
  el.notifCountPill.classList.toggle('hidden', unread.length === 0);

  if (unread.length === 0) {
    el.notificationsList.innerHTML = `<div class="empty-note">No alerts</div>`;
    return;
  }

  el.notificationsList.innerHTML = unread.slice(0, 6).map((n) => `
    <div class="notif-card">
      <div class="notif-head">
        <span class="notif-title">${escapeHtml(n.title)}</span>
        <span class="badge ${priorityBadgeClass(n.priority)}">${n.priority === 'MEDIUM' ? 'MED' : escapeHtml(n.priority)}</span>
      </div>
      <div class="notif-msg">${escapeHtml(n.message)}</div>
      <div class="notif-actions">
        ${n.actionLabel && n.actionType !== 'ACK'
          ? `<button class="btn btn-primary btn-xs notif-act-btn" data-id="${escapeHtml(n.id)}" data-action="${escapeHtml(n.actionType)}" data-domain="${escapeHtml(n.targetDomain || '')}">${escapeHtml(n.actionLabel)}</button>`
          : ''}
        <button class="btn btn-xs notif-ack-btn" data-id="${escapeHtml(n.id)}">×</button>
      </div>
    </div>
  `).join('');

  el.notificationsList.querySelectorAll('.notif-ack-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await TrackerApi.ackNotifications({ id: btn.dataset.id });
      await loadPopupData();
    });
  });

  el.notificationsList.querySelectorAll('.notif-act-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await executeAssistantAction(btn.dataset.action, btn.dataset.domain);
      await TrackerApi.ackNotifications({ id: btn.dataset.id });
      await loadPopupData();
    });
  });
}

function renderSuggestions(suggestions) {
  if (!suggestions.length) {
    el.suggestionsList.innerHTML = `<div class="empty-note">No tips yet</div>`;
    return;
  }
  el.suggestionsList.innerHTML = suggestions.slice(0, 4).map((s) => `
    <div class="notif-card">
      <div class="notif-head">
        <span class="notif-title">${escapeHtml(s.title)}</span>
        <span class="badge ${priorityBadgeClass(s.priority)}">${s.priority === 'MEDIUM' ? 'MED' : escapeHtml(s.priority)}</span>
      </div>
      <div class="notif-actions">
        <button class="btn btn-xs sug-act-btn" data-action="${escapeHtml(s.actionCommand)}" data-domain="${escapeHtml(s.targetDomain || '')}">${escapeHtml(s.actionLabel)}</button>
      </div>
    </div>
  `).join('');

  el.suggestionsList.querySelectorAll('.sug-act-btn').forEach((btn) => {
    btn.addEventListener('click', () => executeAssistantAction(btn.dataset.action, btn.dataset.domain));
  });
}

function renderRules(rules) {
  el.rulesCountBadge.textContent = String(rules.length);
  el.rulesList.innerHTML = rules.map((r) => `
    <div class="list-row">
      <div class="list-row-main">
        <div class="list-row-title">${escapeHtml(r.pattern)}</div>
        <div class="list-row-sub">${escapeHtml(categoryLabel(r.category))}${r.dailyLimitMinutes > 0 ? ` · ${r.dailyLimitMinutes}m` : ''}</div>
      </div>
      <div class="list-row-right">
        <span class="badge ${priorityBadgeClass(r.priority)}">${r.priority === 'MEDIUM' ? 'MED' : escapeHtml(r.priority)}</span>
        ${!r.builtIn ? `<button class="btn btn-xs del-rule-btn" data-id="${escapeHtml(r.id)}">×</button>` : ''}
      </div>
    </div>
  `).join('');

  el.rulesList.querySelectorAll('.del-rule-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await TrackerApi.deleteRule(btn.dataset.id);
      await loadPopupData();
    });
  });
}

function applySettingsToUi(settings) {
  currentSettings = settings;
  el.focusToggleBtn.classList.toggle('is-active', Boolean(settings.focusModeEnabled));
  el.focusToggleBtn.textContent = settings.focusModeEnabled ? 'Focus ●' : 'Focus';
  el.pauseToggleBtn.classList.toggle('is-active', Boolean(settings.trackingPaused));
  el.pauseToggleBtn.textContent = settings.trackingPaused ? 'Resume' : 'Pause';

  el.setHighGoal.value = settings.dailyHighPriorityGoalMinutes || 120;
  el.setLowLimit.value = settings.dailyLowPriorityLimitMinutes || 45;
  el.setWatchAlert.value = settings.continuousWatchAlertMinutes || 30;
  el.setBreakAlert.value = settings.breakReminderMinutes || 50;
  el.setNotifEnabled.checked = settings.notificationsEnabled !== false;
}

async function executeAssistantAction(action, domain) {
  if (action === 'ENABLE_FOCUS' || action === 'START_25M_FOCUS' || action === 'REFOCUS') {
    await TrackerApi.saveSettings({ focusModeEnabled: true });
    appendChat('bot', 'Focus ON');
    await loadPopupData();
  } else if (action === 'OPEN_ANALYTICS') {
    openAnalyticsPage();
  } else if (action === 'OPEN_RULES' || action === 'RULE_DOMAIN') {
    if (domain) el.rulePattern.value = domain;
    switchTab('rules');
  } else if (action === 'TAKE_BREAK') {
    appendChat('bot', '5m break recommended.');
  }
}

function appendChat(role, text) {
  const div = document.createElement('div');
  div.className = `chat-msg ${role === 'user' ? 'chat-user' : 'chat-bot'}`;
  div.textContent = text;
  el.chatMessages.appendChild(div);
  el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
}

async function askQuestion(q) {
  const question = (q || '').trim();
  if (!question) return;
  appendChat('user', question);
  el.assistantInput.value = '';
  try {
    const res = await TrackerApi.askAssistant(question, toLocalDateString());
    appendChat('bot', res.reply || '—');
  } catch {
    appendChat('bot', 'Backend offline');
  }
}

el.assistantForm.addEventListener('submit', (e) => {
  e.preventDefault();
  askQuestion(el.assistantInput.value);
});

document.querySelectorAll('.prompt-chip').forEach((chip) => {
  chip.addEventListener('click', () => askQuestion(chip.dataset.q));
});

el.ackAllBtn.addEventListener('click', async () => {
  try {
    await TrackerApi.ackNotifications({ all: true });
    await loadPopupData();
  } catch {
    // offline
  }
});

el.focusToggleBtn.addEventListener('click', async () => {
  try {
    const next = !(currentSettings && currentSettings.focusModeEnabled);
    const updated = await TrackerApi.saveSettings({ focusModeEnabled: next });
    applySettingsToUi(updated);
  } catch {
    // offline
  }
});

el.pauseToggleBtn.addEventListener('click', async () => {
  const nextPaused = !(currentSettings && currentSettings.trackingPaused);
  await chrome.runtime.sendMessage({ type: 'SET_PAUSED', paused: nextPaused });
  await loadPopupData();
});

el.ruleForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const pattern = el.rulePattern.value.trim();
  if (!pattern) return;
  try {
    await TrackerApi.saveRule({
      pattern,
      priority: el.rulePriority.value,
      category: el.ruleCategory.value,
      dailyLimitMinutes: Number(el.ruleLimit.value) || 0
    });
    el.ruleLimit.value = '';
    await loadPopupData();
  } catch {
    updateConnectionUi(false, 0);
  }
});

el.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const updated = await TrackerApi.saveSettings({
      dailyHighPriorityGoalMinutes: Number(el.setHighGoal.value) || 120,
      dailyLowPriorityLimitMinutes: Number(el.setLowLimit.value) || 45,
      continuousWatchAlertMinutes: Number(el.setWatchAlert.value) || 30,
      breakReminderMinutes: Number(el.setBreakAlert.value) || 50,
      notificationsEnabled: el.setNotifEnabled.checked
    });
    applySettingsToUi(updated);
  } catch {
    updateConnectionUi(false, 0);
  }
});

async function loadPopupData() {
  const flushRes = await chrome.runtime.sendMessage({ type: 'FLUSH_NOW' }).catch(() => null);
  const bgState = (flushRes && flushRes.state) || (await chrome.storage.local.get([
    'lastLiveSnapshot',
    'localFallbackToday',
    'pendingQueue',
    'trackingPaused'
  ]));

  const queueLen = Array.isArray(bgState.pendingQueue) ? bgState.pendingQueue.length : 0;

  try {
    const today = toLocalDateString();
    const [summary, notifsRes, insightsRes, rulesRes] = await Promise.all([
      TrackerApi.todaySummary(),
      TrackerApi.getNotifications(false),
      TrackerApi.getInsights(today),
      TrackerApi.getRules()
    ]);

    updateConnectionUi(true, 0);
    renderLiveActivity(bgState.lastLiveSnapshot, summary.liveCurrent);
    renderTodayOverview(summary);
    if (summary.settings) {
      applySettingsToUi(summary.settings);
    }
    renderNotifications(notifsRes.notifications || []);
    renderSuggestions(insightsRes.suggestions || []);
    renderRules(rulesRes.rules || []);
  } catch {
    updateConnectionUi(false, queueLen);
    renderLiveActivity(bgState.lastLiveSnapshot, null);
    const fallback = bgState.localFallbackToday;
    if (fallback && fallback.date === toLocalDateString()) {
      const topDomains = Object.entries(fallback.domainSeconds || {})
        .sort((a, b) => b[1] - a[1])
        .map(([domain, seconds]) => ({ domain, seconds }));
      const watchList = Object.values(fallback.watchItems || {})
        .sort((a, b) => b.watchSeconds - a.watchSeconds);
      renderTodayOverview({
        ...fallback,
        focusScore: 0,
        highPrioritySeconds: 0,
        mediumPrioritySeconds: fallback.totalActiveSeconds,
        lowPrioritySeconds: 0,
        topDomains,
        watchList
      });
    }
    applySettingsToUi({
      trackingPaused: Boolean(bgState.trackingPaused),
      focusModeEnabled: false,
      dailyHighPriorityGoalMinutes: 120,
      dailyLowPriorityLimitMinutes: 45,
      continuousWatchAlertMinutes: 30,
      breakReminderMinutes: 50,
      notificationsEnabled: true
    });
  }
}

loadPopupData();
