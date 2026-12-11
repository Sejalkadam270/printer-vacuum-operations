// All timestamps are stored as readable local-time text: "YYYY-MM-DD HH:mm:ss"
// in APP_TIMEZONE (default Asia/Kolkata). This sorts correctly as text, is easy to
// read in the sheet, and the calendar day is simply the first 10 characters.

const TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23',
});

export function toStamp(date = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

export const nowStamp = () => toStamp(new Date());

// "YYYY-MM-DD" of a stored timestamp ('' if it is not in the expected format).
export function dayKey(stamp) {
  const s = String(stamp || '');
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

export const todayKey = () => nowStamp().slice(0, 10);
