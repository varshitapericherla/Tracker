// Habit reminders as local phone notifications: scheduled on the phone, so they work offline
// and cost nothing. Each reminder time repeats on the habit's days: daily, on its weekdays,
// or on its dates of the month. The web app has no reminders (browsers can't schedule them).
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { Habit } from '@/api/types';
import { CATEGORY_CHECK, CATEGORY_COUNT, setupReminderButtons } from './habitActions';

const SIGNATURE_KEY = 'tracker.reminderSignature.v1';
const CHANNEL = 'habits';
const MAX_SCHEDULED = 450; // Android allows ~500 alarms per app

export const remindersSupported = Platform.OS !== 'web';

if (remindersSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

const parse = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return { hour: h, minute: m };
};

function body(h: Habit): string {
  if (h.kind === 'COUNT') return h.schedule === 'HOURLY' ? 'Time for the next one. Tap +1 Done below.' : `Goal today: ${h.target}. Tap +1 Done below.`;
  if (h.kind === 'MONEY') return 'Quick check on your money habit.';
  return 'Time for it. Tap ✓ Done below when it’s done.';
}

function triggers(h: Habit): Notifications.SchedulableNotificationTriggerInput[] {
  const out: Notifications.SchedulableNotificationTriggerInput[] = [];
  for (const time of h.reminders) {
    const { hour, minute } = parse(time);
    if (h.schedule === 'WEEKDAYS') {
      for (let bit = 0; bit < 7; bit++) {
        if (!(h.weekdaysMask & (1 << bit))) continue;
        // ours: bit 0 = Monday; theirs: 1 = Sunday, 2 = Monday …
        const weekday = bit === 6 ? 1 : bit + 2;
        out.push({ type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute, channelId: CHANNEL });
      }
    } else if (h.schedule === 'MONTH_DAYS') {
      for (let day = 1; day <= 31; day++) {
        if (!(h.monthDaysMask & (1 << (day - 1)))) continue;
        out.push({ type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day, hour, minute, channelId: CHANNEL });
      }
    } else if (h.schedule === 'EVERY_N_DAYS') {
      // No "every N days" repeat exists, so book the next few weeks one by one (refreshed each week).
      const start = new Date(h.startDate + 'T00:00:00');
      const now = new Date();
      for (let i = 0; i < 60; i++) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute);
        const diff = Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() - start.getTime()) / 86_400_000);
        if (diff < 0 || diff % h.timesPerPeriod !== 0 || day <= now) continue;
        out.push({ type: Notifications.SchedulableTriggerInputTypes.DATE, date: day, channelId: CHANNEL });
      }
    } else {
      out.push({ type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL });
    }
  }
  return out;
}

// Every-N-days reminders are booked ahead one by one, so they're refreshed once a week.
const week = () => Math.floor(Date.now() / (7 * 86_400_000));
const signature = (habits: Habit[]) =>
  JSON.stringify([
    'v2', // v2: reminders stay until done and carry a Done button
    habits.some((h) => h.schedule === 'EVERY_N_DAYS' && h.reminders.length) ? week() : 0,
    ...habits.map((h) => [h.id, h.name, h.emoji, h.kind, h.target, h.schedule, h.weekdaysMask, h.monthDaysMask, h.timesPerPeriod, h.startDate, h.reminders]),
  ]);

/** Asks for notification permission. Returns whether reminders can be shown. */
export async function askReminderPermission(): Promise<boolean> {
  if (!remindersSupported) return false;
  const now = await Notifications.getPermissionsAsync();
  if (now.granted) return true;
  if (!now.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Makes the phone's scheduled reminders match the habits. Cheap when nothing changed. */
export async function syncReminders(habits: Habit[]): Promise<void> {
  if (!remindersSupported) return;
  const sig = signature(habits);
  if ((await AsyncStorage.getItem(SIGNATURE_KEY)) === sig) return;

  await Notifications.cancelAllScheduledNotificationsAsync();
  const wanted = habits.filter((h) => h.reminders.length > 0);
  if (wanted.length > 0) {
    if (!(await Notifications.getPermissionsAsync()).granted) return; // try again once they allow it
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Habit reminders',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    await setupReminderButtons();
    let count = 0;
    for (const h of wanted) {
      for (const trigger of triggers(h)) {
        if (count++ >= MAX_SCHEDULED) break;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `${h.emoji} ${h.name}`,
            body: body(h),
            data: { habitId: h.id },
            // Stays in the shade until it's ticked (Done button or in the app) or tapped.
            sticky: h.kind !== 'MONEY',
            ...(h.kind === 'MONEY' ? {} : { categoryIdentifier: h.kind === 'COUNT' ? CATEGORY_COUNT : CATEGORY_CHECK }),
          },
          trigger,
        });
      }
    }
  }
  await AsyncStorage.setItem(SIGNATURE_KEY, sig);
}

/** Sign out: no reminders for an account that isn't here any more. */
export async function clearReminders(): Promise<void> {
  if (!remindersSupported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await AsyncStorage.removeItem(SIGNATURE_KEY);
}
