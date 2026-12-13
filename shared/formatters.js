export function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (sec < 60) {
    return `${sec}s`;
  }
  const mins = Math.floor(sec / 60);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours > 0) {
    return `${hours}h ${remMins}m`;
  }
  return `${mins}m`;
}

export function formatShortHours(totalSeconds) {
  const sec = Math.max(0, Number(totalSeconds) || 0);
  if (sec === 0) return '0m';
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))}m`;
  return `${(sec / 3600).toFixed(1)}h`;
}

export function toLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toLocalMonthString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatFriendlyDate(isoDate) {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function priorityBadgeClass(priority) {
  const p = String(priority || 'MEDIUM').toUpperCase();
  if (p === 'HIGH') return 'badge-high';
  if (p === 'LOW') return 'badge-low';
  return 'badge-medium';
}

export function categoryLabel(category) {
  const map = {
    WORK: 'Work & Dev',
    LEARNING: 'Learning & Docs',
    VIDEO: 'Video & Streaming',
    SOCIAL: 'Social & Feeds',
    SHOPPING: 'Shopping',
    NEWS: 'News & Reading',
    OTHER: 'General'
  };
  return map[String(category || '').toUpperCase()] || category || 'General';
}
