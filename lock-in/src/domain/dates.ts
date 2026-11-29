/** Local-date helpers. All dates are ISO "YYYY-MM-DD" in the device's local time. */
export type ISODate = string;

export function toISO(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(a).getTime() - fromISO(b).getTime()) / 86400000);
}

/** Monday-based day index 1–7. */
export function dayIndex(s: ISODate): number {
  const g = fromISO(s).getDay();
  return g === 0 ? 7 : g;
}

/** Monday on or after the given date. */
export function nextMonday(s: ISODate): ISODate {
  const idx = dayIndex(s);
  return idx === 1 ? s : addDays(s, 8 - idx);
}

export function mondayOf(s: ISODate): ISODate {
  return addDays(s, 1 - dayIndex(s));
}

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function fmtShort(s: ISODate): string {
  const d = fromISO(s);
  return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`;
}
export function fmtDayMonth(s: ISODate): string {
  const d = fromISO(s);
  return `${d.getDate()} ${MON[d.getMonth()]}`;
}
export function dowLabel(s: ISODate): string {
  return DOW[fromISO(s).getDay()];
}
export function monthLabel(year: number, month: number): string {
  return `${MON[month]} ${year}`;
}

/**
 * "mm:ss", "h:mm:ss" or "m:ss.d" (splits) → seconds. Without a colon, "7.18" reads as 7:18
 * and a bare number as seconds.
 */
export function parseTime(v?: string): number | undefined {
  if (!v) return undefined;
  const t = v.trim();
  if (!t) return undefined;
  const parts = t.includes(':') ? t.split(':') : t.includes('.') ? t.split('.') : [t];
  const nums = parts.map((p) => Number(p));
  if (nums.some((p) => Number.isNaN(p))) return undefined;
  return nums.reduce((s, p) => s * 60 + p, 0);
}

export function fmtTime(sec?: number): string {
  if (sec === undefined || Number.isNaN(sec)) return '—';
  const neg = sec < 0;
  sec = Math.abs(Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const core = h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  return (neg ? '-' : '') + core;
}

export function fmtSplit(sec?: number): string {
  if (sec === undefined) return '—';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
