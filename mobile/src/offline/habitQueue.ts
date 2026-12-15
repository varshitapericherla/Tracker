// Habit ticks made without a connection. A tick is "set this day to N", so only the latest
// one per habit and day matters, and sending it twice is harmless.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, send } from '@/api/client';

const KEY = 'tracker.pendingHabitLogs.v1';

export interface HabitLog {
  habitId: string;
  day: string;
  value: number;
  skipped: boolean;
}

let pending: HabitLog[] | null = null;
let flushing: Promise<number> | null = null;

async function load(): Promise<HabitLog[]> {
  if (pending) return pending;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    pending = raw ? (JSON.parse(raw) as HabitLog[]) : [];
  } catch {
    pending = [];
  }
  return pending;
}

async function save(list: HabitLog[]) {
  pending = list;
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

export async function enqueueHabitLog(log: HabitLog) {
  const list = await load();
  await save([...list.filter((l) => !(l.habitId === log.habitId && l.day === log.day)), log]);
}

export async function hasPendingHabitLogs() {
  return (await load()).length > 0;
}

export async function clearHabitQueue() {
  await save([]);
}

export const sendHabitLog = (l: HabitLog) =>
  send<unknown>('PUT', `/api/habits/${l.habitId}/log?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata')}`,
    { day: l.day, value: l.value, skipped: l.skipped });

/** Sends what's waiting. Stops at the first network error; drops ticks the server rejects. */
export function flushHabitQueue(): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    for (const l of [...(await load())]) {
      try {
        await sendHabitLog(l);
        sent++;
      } catch (e) {
        if (!(e instanceof ApiError) || e.status === 0 || e.status === 401 || e.status >= 500) break;
      }
      await save((await load()).filter((p) => p !== l));
    }
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
