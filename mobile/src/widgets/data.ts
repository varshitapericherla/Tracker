// What the home-screen widgets show. The app saves a snapshot whenever it loads fresh numbers;
// widgets show that snapshot and try to refresh it from the server every 30 minutes.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Habit, Insights } from '@/api/types';

const KEY = 'tracker.widgetSnapshot.v1';
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';

export interface WidgetSnapshot {
  month: { name: string; spent: number; budget: number | null; left: number | null } | null;
  habits: { done: number; total: number; bestStreak: number; bestName: string | null } | null;
  updatedAt: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function monthPart(i: Insights): WidgetSnapshot['month'] {
  const start = new Date(i.start + 'T00:00:00');
  return { name: MONTHS[start.getMonth()], spent: i.spent, budget: i.budget, left: i.budgetLeft };
}

export function habitsPart(list: Habit[]): WidgetSnapshot['habits'] {
  const today = list.filter((h) => h.today.due);
  const done = today.filter((h) => h.today.state === 'DONE' || h.today.skipped).length;
  const best = list.reduce<Habit | null>((b, h) => (!b || h.stats.currentStreak > b.stats.currentStreak ? h : b), null);
  return { done, total: today.length, bestStreak: best?.stats.currentStreak ?? 0, bestName: best?.stats.currentStreak ? best.name : null };
}

export async function loadSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as WidgetSnapshot) : null;
  } catch {
    return null;
  }
}

export async function saveSnapshot(part: Partial<Omit<WidgetSnapshot, 'updatedAt'>>): Promise<WidgetSnapshot> {
  const old = await loadSnapshot();
  const next: WidgetSnapshot = { month: null, habits: null, ...old, ...part, updatedAt: new Date().toISOString() };
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export async function clearSnapshot() {
  await AsyncStorage.removeItem(KEY);
}

/** Fresh numbers straight from the server (used by widgets when the app is closed). */
export async function fetchSnapshot(token: string): Promise<WidgetSnapshot | null> {
  const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata');
  const today = new Date();
  const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const get = async <T,>(path: string): Promise<T> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15_000);
    try {
      const res = await fetch(API_URL + path, { headers: { Authorization: `Bearer ${token}` }, signal: ctrl.signal });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    const [insights, habits] = await Promise.all([
      get<Insights>(`/api/insights?period=MONTH&date=${date}&tz=${tz}`),
      get<Habit[]>(`/api/habits?tz=${tz}`),
    ]);
    return saveSnapshot({ month: monthPart(insights), habits: habitsPart(habits) });
  } catch {
    return null;
  }
}
