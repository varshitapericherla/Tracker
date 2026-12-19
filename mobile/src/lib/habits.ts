// Small helpers shared by the habit screens.
import type { DayState, Habit, HabitInput } from '@/api/types';
import { money } from './format';

export const HABIT_COLOR = '#D7F56B';

/** One-tap starters. Money ones are ticked by the app from your entries. */
export const STARTERS: { key: string; label: string; input: HabitInput }[] = [
  { key: 'cook', label: 'Cook at home', input: { name: 'Cook at home', emoji: '🍳', color: HABIT_COLOR, kind: 'CHECK', schedule: 'DAILY', reminders: ['19:00'] } },
  { key: 'gym', label: 'Gym', input: { name: 'Gym', emoji: '🏋️', color: HABIT_COLOR, kind: 'CHECK', schedule: 'TIMES_PER_WEEK', timesPerPeriod: 4, reminders: ['07:00'] } },
  { key: 'read', label: 'Read 20 pages', input: { name: 'Read', emoji: '📚', color: HABIT_COLOR, kind: 'COUNT', target: 20, schedule: 'DAILY', reminders: ['21:30'] } },
  { key: 'water', label: 'Water every 2 h', input: { name: 'Water', emoji: '💧', color: HABIT_COLOR, kind: 'COUNT', schedule: 'HOURLY', everyHours: 2, windowFrom: '08:00', windowUntil: '22:00', reminders: slots('08:00', '22:00', 2) } },
  { key: 'walk', label: 'Walk every other day', input: { name: 'Walk', emoji: '🚶', color: HABIT_COLOR, kind: 'CHECK', schedule: 'EVERY_N_DAYS', timesPerPeriod: 2, reminders: ['18:00'] } },
  { key: 'sleep', label: 'Sleep by 11', input: { name: 'Sleep by 11', emoji: '😴', color: HABIT_COLOR, kind: 'CHECK', schedule: 'DAILY', reminders: ['22:30'] } },
  { key: 'bills', label: 'Pay bills on the 1st', input: { name: 'Pay bills', emoji: '🧾', color: HABIT_COLOR, kind: 'CHECK', schedule: 'MONTH_DAYS', monthDaysMask: 1, reminders: ['10:00'] } },
];

/** "7" → 07:00, "730" → 07:30, "21:05" → 21:05. null when it isn't a time. */
export function normalizeTime(input: string): string | null {
  // "9 pm", "9:30pm", "12 am" → 24-hour time
  const lower = input.toLowerCase();
  const pm = /p\.?\s*m/.test(lower);
  const am = /a\.?\s*m/.test(lower);
  const raw = lower.replace(/[ap]\.?\s*m\.?/g, '').trim();
  const t = normalize24(raw);
  if (!t || (!pm && !am)) return t;
  let h = Number(t.slice(0, 2));
  if (h > 12) return null; // "21 pm" makes no sense
  if (pm && h < 12) h += 12;
  if (am && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}${t.slice(2)}`;
}

function normalize24(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, '');
  let h: number;
  let m: number;
  if (raw.includes(':')) {
    const [a, b = '0'] = raw.split(':');
    h = Number(a);
    m = Number(b.replace(/[^0-9]/g, '') || 0);
  } else if (digits.length <= 2) {
    h = Number(digits);
    m = 0;
  } else {
    h = Number(digits.slice(0, digits.length - 2));
    m = Number(digits.slice(-2));
  }
  if (!digits || !Number.isInteger(h) || !Number.isInteger(m) || h > 23 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toMin(t: string) {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
}

function fromMin(n: number) {
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

/** Times of an hourly habit: from, from + N h … until. */
export function slots(from: string, until: string, everyHours: number): string[] {
  const out: string[] = [];
  if (!from || !until || everyHours < 1) return out;
  for (let t = toMin(from); t <= toMin(until) && out.length < 24; t += everyHours * 60) out.push(fromMin(t));
  return out;
}

/** The small line under a habit's name. */
export function progressLine(h: Habit): string {
  const t = h.today;
  if (t.skipped) return 'Skipped today';
  if (h.kind === 'MONEY') {
    const spent = t.spentSoFar ?? 0;
    switch (h.moneyRule) {
      case 'NO_SPEND':
        return t.state === 'MISSED' ? `Spent ${money(spent)} today` : 'Nothing spent so far';
      case 'NO_CATEGORY':
        return t.state === 'MISSED' ? 'Spent on it today' : 'Not spent on it so far';
      case 'UNDER_DAILY_BUDGET':
        return t.limit == null ? 'Set a monthly budget in Me first' : `${money(spent)} of ${money(t.limit)} today`;
      case 'UNDER_AMOUNT':
        return `${money(spent)} of ${money(t.limit ?? 0)} today`;
    }
  }
  if (h.stats.periodTarget != null) {
    const unit = h.schedule === 'TIMES_PER_WEEK' ? 'this week' : 'this month';
    return `${h.stats.periodDone ?? 0} of ${h.stats.periodTarget} ${unit}`;
  }
  if (h.kind === 'COUNT') return `${t.value} of ${t.target} today${h.schedule === 'HOURLY' ? ` · ${h.scheduleText.toLowerCase()}` : ''}`;
  return h.scheduleText;
}

export function streakText(h: Habit): string | null {
  const n = h.stats.currentStreak;
  if (n <= 0) return null;
  const unit = h.stats.streakUnit === 'days' ? (n === 1 ? 'day' : 'days') : h.stats.streakUnit === 'weeks' ? (n === 1 ? 'wk' : 'wks') : n === 1 ? 'mo' : 'mos';
  return `🔥 ${n} ${unit}`;
}

/** Counts toward today's ring: due today (or any-day habits not yet at their goal for the period). */
export const inToday = (h: Habit) =>
  h.today.due && (h.stats.periodTarget == null || (h.stats.periodDone ?? 0) < h.stats.periodTarget || h.today.state === 'DONE');

export const isDone = (s: DayState) => s === 'DONE';

/** Finished for today: done, skipped, a money habit already broken today, or (for "4 times a week") the week's goal is met. */
export const doneForToday = (h: Habit) =>
  h.today.state === 'DONE' || h.today.skipped || (h.kind === 'MONEY' && h.today.state === 'MISSED') || (h.stats.periodTarget != null && (h.stats.periodDone ?? 0) >= h.stats.periodTarget);

/**
 * The time a habit is due next today, in minutes after midnight, or null when it has no reminder.
 * A count habit with several times (water every 2 h) moves on to its next time as you add to it.
 */
export function dueMinute(h: Habit): number | null {
  const times = [...h.reminders].sort();
  if (times.length === 0) return null;
  const i = h.kind === 'COUNT' && times.length > 1 ? Math.min(h.today.value, times.length - 1) : 0;
  return toMin(times[i]);
}

export const minuteToTime = (n: number) => fromMin(n);

export type DayPart = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT' | 'ANYTIME';

export const DAY_PARTS: { key: DayPart; label: string; emoji: string; from: number }[] = [
  { key: 'MORNING', label: 'Morning', emoji: '🌅', from: 0 },
  { key: 'AFTERNOON', label: 'Afternoon', emoji: '☀️', from: 12 * 60 },
  { key: 'EVENING', label: 'Evening', emoji: '🌆', from: 17 * 60 },
  { key: 'NIGHT', label: 'Night', emoji: '🌙', from: 21 * 60 },
  { key: 'ANYTIME', label: 'Any time today', emoji: '🕐', from: Infinity },
];

export function dayPart(minute: number | null): DayPart {
  if (minute == null) return 'ANYTIME';
  if (minute < 12 * 60) return 'MORNING';
  if (minute < 17 * 60) return 'AFTERNOON';
  if (minute < 21 * 60) return 'EVENING';
  return 'NIGHT';
}

/** "in 40 min", "in 2 h", "now", "1 h late". */
export function relative(due: number, now: number): string {
  const d = due - now;
  const abs = Math.abs(d);
  const text = abs < 60 ? `${abs} min` : `${Math.floor(abs / 60)} h${abs % 60 >= 30 ? ' 30 min' : ''}`;
  if (abs < 5) return 'now';
  return d > 0 ? `in ${text}` : `${text} late`;
}
