// Money and date helpers. Hand-written so they behave the same on every phone (no Intl gaps).

/** 1234567.5 -> "12,34,567.50" (Indian grouping). Whole numbers drop the decimals. */
export function groupIndian(n: number, decimals: 'auto' | 0 | 2 = 'auto'): string {
  const abs = Math.abs(n);
  const fixed = decimals === 'auto' ? (Number.isInteger(abs) ? abs.toFixed(0) : abs.toFixed(2)) : abs.toFixed(decimals);
  const [int, frac] = fixed.split('.');
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3;
  return frac ? `${grouped}.${frac}` : grouped;
}

/** "₹1,250" / "−₹40" / "+₹1,705" (sign: 'plus' shows + for received money). */
export function money(n: number, opts: { sign?: 'minus' | 'plus' } = {}): string {
  const body = '₹' + groupIndian(n);
  if (n < 0) return (opts.sign === 'plus' ? '+' : '−') + body;
  return body;
}

/** Amounts as shown in lists: spending plain, money in with a +. */
export const entryAmount = (amount: number) => (amount < 0 ? '+₹' + groupIndian(-amount) : '₹' + groupIndian(amount));

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
export const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();

/** Local calendar date as yyyy-mm-dd (what the insights API expects). */
export function isoDate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "TODAY", "YESTERDAY", "THU, 3 DEC" */
export function dayHeader(d: Date, now = new Date()): string {
  if (sameDay(d, now)) return 'TODAY';
  if (sameDay(d, addDays(now, -1))) return 'YESTERDAY';
  const year = d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`.toUpperCase();
}

/** "2:40 PM" */
export function time(d: Date): string {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Fri, 4 Dec" */
export const shortDate = (d: Date) => `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
export const monthShort = (m: number) => MONTHS[m];
