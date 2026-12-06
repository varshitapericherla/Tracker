import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthProvider';
import { flushQueue, loadQueue, usePendingEntries } from './queue';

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

  return null;
}
