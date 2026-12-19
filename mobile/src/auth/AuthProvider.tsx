import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAuthToken, send, setAuthToken, setUnauthorizedHandler } from '@/api/client';
import { keys } from '@/api/hooks';
import type { AuthResponse } from '@/api/types';
import { loadToken, saveToken } from './tokenStore';
import { clearQueue } from '@/offline/queue';
import { clearHabitQueue } from '@/offline/habitQueue';
import { clearReminders } from '@/lib/reminders';
import { clearWidgets } from '@/widgets/sync';

interface AuthContextValue {
  ready: boolean; // finished reading the saved token
  signedIn: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  const apply = useCallback(
    async (next: string | null) => {
      setAuthToken(next);
      setToken(next);
      await saveToken(next);
      if (!next) qc.clear();
    },
    [qc],
  );

  useEffect(() => {
    loadToken().then((saved) => {
      setAuthToken(saved);
      setToken(saved);
      setReady(true);
      // Stay signed in: swap the saved login for a fresh one in the background. Offline or a
      // sleeping server just means we try again next time; an expired login signs out (401).
      if (saved) {
        send<AuthResponse>('POST', '/api/auth/refresh')
          .then(async (res) => {
            if (getAuthToken() !== saved) return; // signed out or in again meanwhile
            setAuthToken(res.token);
            await saveToken(res.token);
            qc.setQueryData(keys.me, res.user);
          })
          .catch(() => {});
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void apply(null));
    return () => setUnauthorizedHandler(null);
  }, [apply]);

  const finish = useCallback(
    async (res: AuthResponse) => {
      qc.setQueryData(keys.me, res.user);
      await apply(res.token);
    },
    [apply, qc],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      signedIn: !!token,
      signIn: async (email, password) => finish(await send<AuthResponse>('POST', '/api/auth/login', { email, password })),
      signUp: async (name, email, password) =>
        finish(await send<AuthResponse>('POST', '/api/auth/signup', { name, email, password })),
      // Explicit sign out also drops unsent offline entries (an expired login keeps them).
      signOut: async () => {
        await clearQueue();
        await clearHabitQueue();
        await clearReminders().catch(() => {});
        await clearWidgets().catch(() => {});
        await apply(null);
      },
    }),
    [ready, token, finish, apply],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
