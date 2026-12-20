// The "✓ Done" / "+1" buttons on habit reminders. A tap ticks the habit without opening the app.
// With the app closed, Android runs ACTION_TASK in the background (registered in index.ts);
// with the app open, the response listener in OfflineSync handles it.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { ApiError, get, getAuthToken, setAuthToken } from '@/api/client';
import type { Habit } from '@/api/types';
import { enqueueHabitLog, sendHabitLog } from '@/offline/habitQueue';

export const ACTION_TASK = 'habit-notification-action';
export const CATEGORY_CHECK = 'habit_check';
export const CATEGORY_COUNT = 'habit_count';
const ACTION_DONE = 'done';
const ACTION_PLUS = 'plus_one';

const supported = Platform.OS !== 'web';

/** The buttons each kind of reminder carries. Safe to call again. */
export async function setupReminderButtons() {
  if (!supported) return;
  await Notifications.setNotificationCategoryAsync(CATEGORY_CHECK, [
    { identifier: ACTION_DONE, buttonTitle: '✓ Done', options: { opensAppToForeground: false } },
  ]);
  await Notifications.setNotificationCategoryAsync(CATEGORY_COUNT, [
    { identifier: ACTION_PLUS, buttonTitle: '+1 Done', options: { opensAppToForeground: false } },
  ]);
}

const tz = () => encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata');

function localDay() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Finds the habit id in a reminder (the data can arrive as an object or as a JSON string). */
function habitIdOf(n: Notifications.Notification | undefined): string | null {
  const content = n?.request?.content as (Notifications.NotificationContent & { dataString?: string }) | undefined;
  let data: Record<string, unknown> | null | undefined = content?.data;
  if ((!data || !data.habitId) && content?.dataString) {
    try {
      data = JSON.parse(content.dataString);
    } catch {
      data = null;
    }
  }
  return typeof data?.habitId === 'string' ? data.habitId : null;
}

const handled = new Set<string>();

/**
 * Handles a tap on a reminder button: ticks the habit (or adds one) and clears the reminder.
 * Returns true when it recorded something. Taps on the reminder itself are left to the app.
 */
export async function handleReminderAction(response: Notifications.NotificationResponse): Promise<boolean> {
  const action = response.actionIdentifier;
  if (action !== ACTION_DONE && action !== ACTION_PLUS) return false;
  const notificationId = response.notification?.request?.identifier;
  const habitId = habitIdOf(response.notification);
  if (!habitId) return false;
  const key = `${notificationId}|${action}|${response.notification?.date ?? ''}`;
  if (handled.has(key)) return false; // the same tap reported twice
  handled.add(key);

  if (!getAuthToken()) setAuthToken(await SecureStore.getItemAsync('tracker.token').catch(() => null));
  if (!getAuthToken()) return false;

  let ok = false;
  if (action === ACTION_DONE) {
    const log = { habitId, day: localDay(), value: 1, skipped: false };
    try {
      await sendHabitLog(log);
      ok = true;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
        await enqueueHabitLog(log); // sent when the app next opens
        ok = true;
      }
    }
  } else {
    // "+1" needs today's count, so it needs a connection.
    try {
      const h = (await get<Habit[]>(`/api/habits?tz=${tz()}`)).find((x) => x.id === habitId);
      if (h) {
        await sendHabitLog({ habitId, day: h.today.day, value: h.today.value + 1, skipped: false });
        ok = true;
      }
    } catch {
      ok = false;
    }
  }
  if (ok && notificationId) await Notifications.dismissNotificationAsync(notificationId).catch(() => {});
  if (!ok) handled.delete(key);
  return ok;
}

/** Ticked in the app: clear that habit's reminders from the notification shade. */
export async function dismissHabitReminders(habitId: string) {
  if (!supported) return;
  try {
    for (const n of await Notifications.getPresentedNotificationsAsync()) {
      if (habitIdOf(n) === habitId) await Notifications.dismissNotificationAsync(n.request.identifier);
    }
  } catch {
    /* nothing to clear */
  }
}
