import { TrackerApi } from '../shared/api.js';
import {
  categoryLabel,
  escapeHtml,
  formatDuration,
  formatFriendlyDate,
  formatShortHours,
  priorityBadgeClass,
  toLocalDateString,
  toLocalMonthString
} from '../shared/formatters.js';

let currentMonth = toLocalMonthString();
let selectedDate = toLocalDateString();

const el = {
  dbBadge: document.getElementById('dbBadge'),
  offlineNotice: document.getElementById('offlineNotice'),
  prevMonthBtn: document.getElementById('prevMonthBtn'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  monthLabel: document.getElementById('monthLabel'),
  todayBtn: document.getElementById('todayBtn'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  refreshBtn: document.getElementById('refreshBtn'),
  openDebugPageBtn: document.getElementById('openDebugPageBtn'),
  mActiveVal: document.getElementById('mActiveVal'),
  mActiveSub: document.getElementById('mActiveSub'),
  mWatchVal: document.getElementById('mWatchVal'),
  mWatchSub: document.getElementById('mWatchSub'),
  mFocusVal: document.getElementById('mFocusVal'),
  mBestDaySub: document.getElementById('mBestDaySub'),
  mStreakVal: document.getElementById('mStreakVal'),
  mHighLowSub: document.getElementById('mHighLowSub'),
  calendarGrid: document.getElementById('calendarGrid'),
  trendRangeLabel: document.getElementById('trendRangeLabel'),
  trendChartWrap: document.getElementById('trendChartWrap'),
  dbTotalSize: document.getElementById('dbTotalSize'),
  dbBoxesList: document.getElementById('dbBoxesList'),
  selectedDateTitle: document.getElementById('selectedDateTitle'),
  dFocusVal: document.getElementById('dFocusVal'),
  dActiveVal: document.getElementById('dActiveVal'),
  dWatchVal: document.getElementById('dWatchVal'),
  dHighVal: document.getElementById('dHighVal'),
  dLowVal: document.getElementById('dLowVal'),
  donutHigh: document.getElementById('donutHigh'),
  donutMed: document.getElementById('donutMed'),
  donutLow: document.getElementById('donutLow'),
  hourlyChartWrap: document.getElementById('hourlyChartWrap'),
  dWatchCount: document.getElementById('dWatchCount'),
  dWatchList: document.getElementById('dWatchList'),
  dCategoriesList: document.getElementById('dCategoriesList'),
  dDomainsList: document.getElementById('dDomainsList'),
  dInsightsList: document.getElementById('dInsightsList'),
  dateAskForm: document.getElementById('dateAskForm'),
  dateAskInput: document.getElementById('dateAskInput'),
  dateAskAnswer: document.getElementById('dateAskAnswer')
};

function shiftMonth(yearMonthStr, delta) {
  const [y, m] = yearMonthStr.split('-').map(Number);
  return toLocalMonthString(new Date(y, m - 1 + delta, 1));
}

function formatMonthTitle(yearMonthStr) {
  const [y, m] = yearMonthStr.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

function minusDays(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return toLocalDateString(new Date(y, m - 1, d - days));
}

function renderMonthStats(cal) {
  el.monthLabel.textContent = formatMonthTitle(cal.month);
  const active = Number(cal.totalActiveSeconds) || 0;
  const watch = Number(cal.totalWatchSeconds) || 0;
  const watchPct = active > 0 ? Math.round((watch / active) * 100) : 0;

  el.mActiveVal.textContent = formatDuration(active);
  el.mActiveSub.textContent = `${cal.activeDays || 0}d`;
  el.mWatchVal.textContent = formatDuration(watch);
  el.mWatchSub.textContent = `${watchPct}%`;
  el.mFocusVal.textContent = `${cal.averageFocusScore || 0}`;
  el.mBestDaySub.textContent = cal.bestFocusDate
    ? `${cal.bestFocusDate.slice(5)} (${cal.bestFocusScore})`
    : '—';
  el.mStreakVal.textContent = `${cal.streakDays || 0}d`;
  el.mHighLowSub.textContent = `${formatShortHours(cal.highPrioritySeconds)} / ${formatShortHours(cal.lowPrioritySeconds)}`;
}

function renderCalendarGrid(cal) {
  const todayIso = toLocalDateString();
  const pads = Number(cal.firstDayOfWeek) || 0;
  const cells = [];

  for (let i = 0; i < pads; i++) {
    cells.push('<div class="cal-pad"></div>');
  }

  for (const d of cal.days || []) {
    const isSel = d.date === selectedDate;
    const isToday = d.date === todayIso;
    const score = Number(d.focusScore) || 0;
    const scoreCls = score >= 70 ? 'score-high' : (score >= 45 ? 'score-mid' : 'score-low');
    const levelCls = `level-${d.intensityLevel || 0}`;

    cells.push(`
      <button class="cal-cell ${levelCls} ${isSel ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}"
              data-date="${escapeHtml(d.date)}" title="${escapeHtml(d.date)}">
        <div class="cal-cell-top">
          <span class="cal-day-num">${d.day}</span>
          ${d.hasData ? `<span class="cal-score-dot ${scoreCls}">${score}</span>` : ''}
        </div>
        <div>
          ${d.hasData
            ? `<div class="cal-cell-metrics">${formatShortHours(d.totalActiveSeconds)}</div>
               <div class="cal-cell-watch">${d.totalWatchSeconds > 0 ? formatShortHours(d.totalWatchSeconds) : ''}</div>`
            : `<div class="cal-cell-watch muted">—</div>`}
        </div>
      </button>
    `);
  }

  el.calendarGrid.innerHTML = cells.join('');
  el.calendarGrid.querySelectorAll('.cal-cell').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDate = btn.dataset.date;
      loadSelectedDateAndTrend();
      el.calendarGrid.querySelectorAll('.cal-cell').forEach((c) => {
        c.classList.toggle('is-selected', c.dataset.date === selectedDate);
      });
    });
  });
}

function renderTrendChart(days) {
  if (!days || days.length === 0) {
    el.trendChartWrap.innerHTML = '<div class="empty-state">—</div>';
    return;
  }

  const maxSec = Math.max(60, ...days.map((d) => Number(d.totalActiveSeconds) || 0));
  const width = 560;
  const height = 142;
  const padX = 24;
  const chartH = 92;
  const step = (width - padX * 2) / days.length;
  const barW = Math.min(22, step * 0.36);

  const areaPts = days.map((d, i) => {
    const x = padX + step * i + step / 2;
    const y = 108 - ((Number(d.totalActiveSeconds) || 0) / maxSec) * chartH;
    return `${x},${y}`;
  }).join(' ');

  const bars = days.map((d, idx) => {
    const xCenter = padX + step * idx + step / 2;
    const actH = d.totalActiveSeconds > 0 ? Math.max(4, (d.totalActiveSeconds / maxSec) * chartH) : 0;
    const watchH = d.totalWatchSeconds > 0 ? Math.max(3, (d.totalWatchSeconds / maxSec) * chartH) : 0;
    const delay = (idx * 0.04).toFixed(2);
    return `
      <g>
        <rect class="svg-bar" style="animation-delay:${delay}s" x="${xCenter - barW - 1}" y="${108 - actH}" width="${barW}" height="${actH}" rx="4" fill="#3b82f6">
          <title>${d.date} Active: ${formatDuration(d.totalActiveSeconds)}</title>
        </rect>
        <rect class="svg-bar" style="animation-delay:${delay}s" x="${xCenter + 1}" y="${108 - watchH}" width="${barW}" height="${watchH}" rx="4" fill="#f43f5e">
          <title>${d.date} Watch: ${formatDuration(d.totalWatchSeconds)}</title>
        </rect>
        <text x="${xCenter}" y="128" text-anchor="middle" font-size="10.5" fill="#768bad">${d.date.slice(5)}</text>
      </g>
    `;
  }).join('');

  el.trendChartWrap.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="142">
      <line x1="12" y1="108" x2="${width - 12}" y2="108" stroke="#d5e5fb" stroke-width="1"/>
      <polyline fill="none" stroke="rgba(56,189,248,0.45)" stroke-width="2" points="${areaPts}"/>
      ${bars}
    </svg>
  `;
}

function renderPriorityDonut(high, med, low) {
  const C = 238.76;
  const total = high + med + low;
  if (total <= 0) {
    [el.donutHigh, el.donutMed, el.donutLow].forEach((c) => {
      c.style.strokeDasharray = `0 ${C}`;
      c.style.strokeDashoffset = '0';
    });
    return;
  }
  const lenH = (high / total) * C;
  const lenM = (med / total) * C;
  const lenL = (low / total) * C;

  el.donutHigh.style.strokeDasharray = `${lenH} ${C - lenH}`;
  el.donutHigh.style.strokeDashoffset = '0';

  el.donutMed.style.strokeDasharray = `${lenM} ${C - lenM}`;
  el.donutMed.style.strokeDashoffset = String(-lenH);

  el.donutLow.style.strokeDasharray = `${lenL} ${C - lenL}`;
  el.donutLow.style.strokeDashoffset = String(-(lenH + lenM));
}

function renderHourlyChart(hourlyActive = [], hourlyWatch = []) {
  const maxSec = Math.max(60, ...hourlyActive.map((v) => Number(v) || 0));
  const width = 520;
  const height = 136;
  const padX = 12;
  const chartH = 92;
  const colW = (width - padX * 2) / 24;

  const bars = Array.from({ length: 24 }, (_, hr) => {
    const act = Number(hourlyActive[hr]) || 0;
    const wat = Number(hourlyWatch[hr]) || 0;
    const x = padX + hr * colW + 2;
    const w = Math.max(6, colW - 4);
    const actH = act > 0 ? Math.max(4, (act / maxSec) * chartH) : 0;
    const watH = wat > 0 ? Math.max(3, (wat / maxSec) * chartH) : 0;
    const delay = (hr * 0.015).toFixed(3);

    return `
      <g>
        <rect class="svg-bar" style="animation-delay:${delay}s" x="${x}" y="${105 - actH}" width="${w}" height="${actH}" rx="3" fill="#3b82f6">
          <title>${String(hr).padStart(2, '0')}:00 · ${formatDuration(act)}</title>
        </rect>
        ${watH > 0 ? `<rect class="svg-bar" style="animation-delay:${delay}s" x="${x}" y="${105 - watH}" width="${w}" height="${watH}" rx="3" fill="#f43f5e" opacity="0.9"></rect>` : ''}
        ${hr % 3 === 0 ? `<text x="${x + w / 2}" y="124" text-anchor="middle" font-size="9.5" fill="#768bad">${String(hr).padStart(2, '0')}</text>` : ''}
      </g>
    `;
  }).join('');

  el.hourlyChartWrap.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="136">
      <line x1="10" y1="105" x2="${width - 10}" y2="105" stroke="#d5e5fb" stroke-width="1"/>
      ${bars}
    </svg>
  `;
}

function renderDateDetails(data) {
  el.selectedDateTitle.textContent = formatFriendlyDate(data.date || selectedDate);
  el.dFocusVal.textContent = `${data.focusScore || 0}`;
  el.dActiveVal.textContent = formatDuration(data.totalActiveSeconds || 0);
  el.dWatchVal.textContent = formatDuration(data.totalWatchSeconds || 0);
  el.dHighVal.textContent = formatDuration(data.highPrioritySeconds || 0);
  el.dLowVal.textContent = formatDuration(data.lowPrioritySeconds || 0);

  renderPriorityDonut(
    Number(data.highPrioritySeconds) || 0,
    Number(data.mediumPrioritySeconds) || 0,
    Number(data.lowPrioritySeconds) || 0
  );
  renderHourlyChart(data.hourlySeconds || [], data.hourlyWatchSeconds || []);

  const watchList = Array.isArray(data.watchList) ? data.watchList : [];
  el.dWatchCount.textContent = String(watchList.length);
  if (watchList.length === 0) {
    el.dWatchList.innerHTML = '<div class="empty-state">No watch data</div>';
  } else {
    el.dWatchList.innerHTML = watchList.map((w) => `
      <div class="row-item">
        <div class="row-main">
          <div class="row-title" title="${escapeHtml(w.title)}">${escapeHtml(w.title)}</div>
          <div class="row-sub">${escapeHtml(w.platform || w.domain)}</div>
        </div>
        <div class="row-right">
          <span class="badge ${priorityBadgeClass(w.priority)}">${w.priority === 'MEDIUM' ? 'MED' : escapeHtml(w.priority)}</span>
          <strong>${formatDuration(w.watchSeconds)}</strong>
        </div>
      </div>
    `).join('');
  }

  const catEntries = Object.entries(data.categorySeconds || {}).sort((a, b) => b[1] - a[1]);
  const totalCatSec = catEntries.reduce((acc, [, v]) => acc + Number(v || 0), 0);
  if (catEntries.length === 0) {
    el.dCategoriesList.innerHTML = '<div class="empty-state">No categories</div>';
  } else {
    el.dCategoriesList.innerHTML = catEntries.map(([cat, sec]) => {
      const pct = totalCatSec > 0 ? Math.round((sec / totalCatSec) * 100) : 0;
      return `
        <div class="cat-bar-item">
          <div class="cat-bar-head">
            <span>${escapeHtml(categoryLabel(cat))}</span>
            <span>${formatDuration(sec)} · ${pct}%</span>
          </div>
          <div class="cat-track"><div class="cat-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');
  }

  const domains = Array.isArray(data.topDomains) ? data.topDomains : [];
  if (domains.length === 0) {
    el.dDomainsList.innerHTML = '<div class="empty-state">No sites</div>';
  } else {
    const maxSec = Math.max(1, ...domains.map((d) => Number(d.seconds) || 0));
    el.dDomainsList.innerHTML = domains.map((d) => {
      const pct = Math.round(((Number(d.seconds) || 0) / maxSec) * 100);
      return `
        <div class="row-item">
          <div class="row-bar-bg" style="width:${pct}%"></div>
          <div class="row-main">
            <div class="row-title">${escapeHtml(d.domain)}</div>
          </div>
          <div class="row-right">
            <strong>${formatDuration(d.seconds)}</strong>
          </div>
        </div>
      `;
    }).join('');
  }

  const insights = Array.isArray(data.insights) ? data.insights : [];
  if (insights.length === 0) {
    el.dInsightsList.innerHTML = '';
  } else {
    el.dInsightsList.innerHTML = insights.slice(0, 4).map((ins) => `
      <button type="button" class="insight-chip" data-q="${escapeHtml(ins.title)}">${escapeHtml(ins.title)}</button>
    `).join('');
    el.dInsightsList.querySelectorAll('.insight-chip').forEach((chip) => {
      chip.addEventListener('click', () => runAsk(chip.dataset.q));
    });
  }
}

function renderDbStats(stats) {
  if (!stats) return;
  const kb = ((Number(stats.totalSizeBytes) || 0) / 1024).toFixed(1);
  el.dbTotalSize.textContent = `${kb} KB`;
  el.dbBoxesList.innerHTML = (stats.boxes || []).map((b) => `
    <span class="db-pill">${escapeHtml(b.boxName)} · ${b.entryCount}</span>
  `).join('');
}

async function runAsk(question) {
  const q = (question || '').trim();
  if (!q) return;
  try {
    const res = await TrackerApi.askAssistant(q, selectedDate);
    el.dateAskAnswer.textContent = res.reply || '—';
    el.dateAskAnswer.classList.remove('hidden');
  } catch {
    el.dateAskAnswer.textContent = 'Offline';
    el.dateAskAnswer.classList.remove('hidden');
  }
}

async function loadSelectedDateAndTrend() {
  try {
    const start = minusDays(selectedDate, 6);
    el.trendRangeLabel.textContent = `${start.slice(5)} → ${selectedDate.slice(5)}`;
    const [dateData, rangeData] = await Promise.all([
      TrackerApi.analyticsDate(selectedDate),
      TrackerApi.analyticsRange(start, selectedDate)
    ]);
    renderDateDetails(dateData);
    renderTrendChart(rangeData.days || []);
  } catch (err) {
    console.warn(err);
  }
}

async function loadAll() {
  try {
    await chrome.runtime.sendMessage({ type: 'FLUSH_NOW' }).catch(() => null);
    const [cal, dbStats] = await Promise.all([
      TrackerApi.calendarMonth(currentMonth),
      TrackerApi.getDbStats()
    ]);

    el.offlineNotice.classList.add('hidden');
    el.dbBadge.textContent = 'Online';
    el.dbBadge.className = 'badge badge-high';

    renderMonthStats(cal);
    renderCalendarGrid(cal);
    renderDbStats(dbStats);
    await loadSelectedDateAndTrend();
  } catch {
    el.offlineNotice.classList.remove('hidden');
    el.dbBadge.textContent = 'Offline';
    el.dbBadge.className = 'badge badge-low';
  }
}

el.prevMonthBtn.addEventListener('click', () => {
  currentMonth = shiftMonth(currentMonth, -1);
  selectedDate = `${currentMonth}-01`;
  loadAll();
});

el.nextMonthBtn.addEventListener('click', () => {
  currentMonth = shiftMonth(currentMonth, 1);
  selectedDate = `${currentMonth}-01`;
  loadAll();
});

el.todayBtn.addEventListener('click', () => {
  currentMonth = toLocalMonthString();
  selectedDate = toLocalDateString();
  loadAll();
});

el.refreshBtn.addEventListener('click', loadAll);
el.openDebugPageBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('debug/debug.html') });
});

el.exportCsvBtn.addEventListener('click', () => {
  window.open(TrackerApi.exportCsvUrl(currentMonth), '_blank');
});

el.dateAskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = el.dateAskInput.value.trim();
  if (!q) return;
  el.dateAskInput.value = '';
  await runAsk(q);
});

loadAll();
