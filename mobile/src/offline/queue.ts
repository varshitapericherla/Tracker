// Offline save queue: entries saved without a connection wait here (on the device)
// and are sent when the server is reachable again. Each has a clientId, so sending
// one twice never creates a duplicate on the server.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, send } from '@/api/client';
import type { Transaction } from '@/api/types';
import type { NewTransaction } from '@/api/hooks';

const KEY = 'tracker.pendingEntries.v1';

let pending: NewTransaction[] = [];
let loaded = false;
let flushing: Promise<number> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

async function persist() {
  await AsyncStorage.setItem(KEY, JSON.stringify(pending));
  emit();
}

export async function loadQueue() {
  if (loaded) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    pending = raw ? (JSON.parse(raw) as NewTransaction[]) : [];
  } catch {
    pending = [];
  }
  loaded = true;
  emit();
}

export async function enqueue(t: NewTransaction) {
  await loadQueue();
  if (!pending.some((p) => p.clientId === t.clientId)) pending = [...pending, t];
  await persist();
}

/** Clears everything waiting (used on sign out, so the next account never gets them). */
export async function clearQueue() {
  pending = [];
  await persist();
}

/**
 * Sends everything waiting, oldest first. Stops at the first network error.
 * Entries the server rejects (e.g. their category was deleted) are dropped.
 * Returns how many were sent.
 */
export function flushQueue(): Promise<number> {
  if (flushing) return flushing;
  flushing = (async () => {
    await loadQueue();
    let sent = 0;
    for (const t of [...pending]) {
      try {
        await send<Transaction>('POST', '/api/transactions', t);
        sent++;
      } catch (e) {
        if (!(e instanceof ApiError) || e.status === 0 || e.status === 401 || e.status >= 500) break;
        // 4xx: the server will never accept it, don't retry forever
      }
      pending = pending.filter((p) => p.clientId !== t.clientId);
      await persist();
    }
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

export const pendingEntries = () => pending;

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Entries saved on this device that haven't reached the server yet. */
export function usePendingEntries() {
  return useSyncExternalStore(subscribe, pendingEntries, pendingEntries);
}
