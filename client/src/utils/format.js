const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Server timestamps are "YYYY-MM-DD HH:mm:ss" in the app's time zone; show them as-is
// (no browser time-zone conversion), e.g. "11 Dec 2026, 3:40 PM".
export function formatDateTime(stamp) {
  if (!stamp) return '—';
  const m = String(stamp).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return stamp;
  const [, y, mo, d, h, mi] = m;
  const hour = Number(h);
  const h12 = hour % 12 || 12;
  return `${Number(d)} ${MONTHS[Number(mo) - 1]} ${y}, ${h12}:${mi} ${hour < 12 ? 'AM' : 'PM'}`;
}

export const PRODUCT_LABELS = { printer: 'Printers', vacuum: 'Vacuum Cleaners' };
