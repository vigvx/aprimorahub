export function toIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function formatDisplayDate(isoOrDate) {
  const date = isoOrDate instanceof Date ? isoOrDate : parseIsoDate(isoOrDate);
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}.${m}.${y}`;
}

export function formatMonthDotYear(yearMonth) {
  const [y, m] = String(yearMonth || '').split('-');
  if (!y || !m) return String(yearMonth || '');
  return `${String(m).padStart(2, '0')}.${y}`;
}