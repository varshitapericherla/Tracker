import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { flushQueue, loadQueue, usePendingEntries } from './queue';
import { flushHabitQueue, hasPendingHabitLogs } from './habitQueue';
import { useHabits, useInsights } from '@/api/hooks';
import { isoDate } from '@/lib/format';
import { updateHabitsWidget, updateMonthWidget } from '@/widgets/sync';
import { syncReminders } from '@/lib/reminders';

const RETRY_MS = 20_000;

/** Sends entries saved offline: on start, when the app comes back to the front, and every 20 s while any wait. */
export function OfflineSync() {
  const { signedIn } = useAuth();
  const pending = usePendingEntries();
  const qc = useQueryClient();

  useEffect(() => {
    void loadQueue();
  }, []);

  useEffect(() => {
    if (!signedIn || pending.length === 0) return;
    const run = () =>
      flushQueue().then((sent) => {
        if (sent > 0) {
          qc.invalidateQueries({ queryKey: ['transactions'] });
          qc.invalidateQueries({ queryKey: ['insights'] });
          qc.invalidateQueries({ queryKey: ['habits'] });
        }
      });
    void run();
    const timer = setInterval(run, RETRY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void run());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
    // re-arm only when the queue goes from empty to non-empty (or sign-in changes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, pending.length > 0, qc]);

  // Habit ticks made offline: sent on start, when the app comes back, and every 20 s.
  useEffect(() => {
    if (!signedIn) return;
    const run = async () => {
      if (!(await hasPendingHabitLogs())) return;
      if ((await flushHabitQueue()) > 0) qc.invalidateQueries({ queryKey: ['habits'] });
    };
    void run();
    const timer = setInterval(run, RETRY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void run());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [signedIn, qc]);

  return signedIn ? <ReminderSync /> : null;
}

/** Keeps the phone's habit reminders in step with the habits (also after a restore or on a new phone). */
function ReminderSync() {
  const { data } = useHabits();
  const { data: month } = useInsights('MONTH', isoDate(new Date()));
  useEffect(() => {
    if (!data) return;
    syncReminders(data).catch(() => {});
    updateHabitsWidget(data).catch(() => {});
  }, [data]);
  useEffect(() => {
    if (month) updateMonthWidget(month).catch(() => {});
  }, [month]);
  return null;
}
