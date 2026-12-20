import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dismissHabitReminders } from '@/lib/habitActions';
import { ApiError, get, send } from './client';
import type {
  AiParsedEntry,
  AiReview,
  AiStatus,
  Category,
  Habit,
  HabitHistory,
  HabitInput,
  ChatTurn,
  ImportBatch,
  ImportMapping,
  ImportPreview,
  ImportResult,
  Insights,
  PeriodKind,
  Tag,
  Transaction,
  User,
} from './types';
import { enqueue } from '@/offline/queue';
import { enqueueHabitLog, sendHabitLog, type HabitLog } from '@/offline/habitQueue';

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';

export const keys = {
  me: ['me'] as const,
  categories: ['categories'] as const,
  transactions: (from?: string, to?: string, categoryId?: string) => ['transactions', from, to, categoryId] as const,
  insights: (kind: PeriodKind, date: string) => ['insights', kind, date] as const,
};

/* ---------- reads ---------- */

export const useMe = (enabled = true) => useQuery({ queryKey: keys.me, queryFn: () => get<User>('/api/me'), enabled });

export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: () => get<Category[]>('/api/categories') });

export function useTransaction(id: string) {
  return useQuery({ queryKey: ['transactions', 'one', id], queryFn: () => get<Transaction>(`/api/transactions/${id}`) });
}

export function useTransactions(range: { from?: Date; to?: Date; categoryId?: string; enabled?: boolean } = {}) {
  const from = range.from?.toISOString();
  const to = range.to?.toISOString();
  const qs = new URLSearchParams();
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  if (range.categoryId) qs.set('categoryId', range.categoryId);
  return useQuery({
    queryKey: keys.transactions(from, to, range.categoryId),
    queryFn: () => get<Transaction[]>(`/api/transactions?${qs}`),
    enabled: range.enabled ?? true,
  });
}

export function useInsights(kind: PeriodKind, date: string) {
  const tz = timeZone();
  return useQuery({
    queryKey: keys.insights(kind, date),
    queryFn: () => get<Insights>(`/api/insights?period=${kind}&date=${date}&tz=${encodeURIComponent(tz)}`),
  });
}

/* ---------- writes ---------- */

/** After any money change, refresh lists and numbers. */
function useInvalidateMoney() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['transactions'] });
    qc.invalidateQueries({ queryKey: ['insights'] });
    qc.invalidateQueries({ queryKey: ['habits'] }); // money habits read entries
  };
}

export interface NewTransaction {
  clientId: string;
  categoryId: string;
  amount: number;
  occurredAt: string;
  note?: string;
  tag?: Tag | null;
  /** 'AI' when type-to-add used the AI to fill it in. */
  source?: 'AI';
}

/** Saves an entry. With no connection (or the server down) it waits on the phone instead: queued = true. */
export function useCreateTransaction() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: async (t: NewTransaction): Promise<{ queued: boolean }> => {
      try {
        await send<Transaction>('POST', '/api/transactions', t);
        return { queued: false };
      } catch (e) {
        if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
          await enqueue(t);
          return { queued: true };
        }
        throw e;
      }
    },
    onSettled: invalidate,
  });
}

export function useMoveTransactions() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: (body: { ids: string[]; categoryId: string }) => send<{ count: number }>('POST', '/api/transactions/move', body),
    onSettled: invalidate,
  });
}

export function useDeleteTransactions() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: (ids: string[]) => send<{ count: number }>('POST', '/api/transactions/delete', { ids }),
    onSettled: invalidate,
  });
}

export interface TransactionChanges {
  categoryId?: string;
  amount?: number;
  occurredAt?: string;
  note?: string;
  tag?: Tag;
  clearTag?: boolean;
}

export function useUpdateTransaction() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: ({ id, ...changes }: TransactionChanges & { id: string }) =>
      send<Transaction>('PATCH', `/api/transactions/${id}`, changes),
    onSettled: invalidate,
  });
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateMoney();
  return useMutation({
    mutationFn: (id: string) => send<void>('DELETE', `/api/transactions/${id}`),
    onSettled: invalidate,
  });
}

export interface CategoryInput {
  name?: string;
  emoji?: string;
  color?: string;
  monthlyLimit?: number;
  clearLimit?: boolean;
  defaultTag?: Tag;
  clearDefaultTag?: boolean;
}

function useInvalidateCategories() {
  const qc = useQueryClient();
  const money = useInvalidateMoney();
  return () => {
    qc.invalidateQueries({ queryKey: keys.categories });
    money();
  };
}

export function useSaveCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: ({ id, ...input }: CategoryInput & { id?: string }) =>
      id ? send<Category>('PATCH', `/api/categories/${id}`, input) : send<Category>('POST', '/api/categories', input),
    onSettled: invalidate,
  });
}

export function useDeleteCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (id: string) => send<void>('DELETE', `/api/categories/${id}`),
    onSettled: invalidate,
  });
}

export function useMergeCategory() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: ({ id, targetId }: { id: string; targetId: string }) =>
      send<{ movedEntries: number }>('POST', `/api/categories/${id}/merge-into/${targetId}`),
    onSettled: invalidate,
  });
}

export function useReorderCategories() {
  const invalidate = useInvalidateCategories();
  return useMutation({
    mutationFn: (ids: string[]) => send<void>('PUT', '/api/categories/order', { ids }),
    onSettled: invalidate,
  });
}

export interface MeChanges {
  name?: string;
  monthlyBudget?: number;
  clearBudget?: boolean;
  cycleStartDay?: number;
  theme?: User['theme'];
  accent?: User['accent'];
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (changes: MeChanges) => send<User>('PATCH', '/api/me', changes),
    onSuccess: (user) => {
      qc.setQueryData(keys.me, user);
      qc.invalidateQueries({ queryKey: ['insights'] });
    },
  });
}

/* ---------- CSV import / export ---------- */

export const usePreviewImport = () =>
  useMutation({
    mutationFn: (csv: string) => send<ImportPreview>('POST', '/api/import/preview', { csv, tz: timeZone() }),
  });

export function useImportCsv() {
  const invalidate = useInvalidateCategories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { fileName: string; csv: string; mapping: ImportMapping[] }) =>
      send<ImportResult>('POST', '/api/import', { ...body, tz: timeZone() }),
    onSettled: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ['imports'] });
    },
  });
}

export const useImportBatches = () =>
  useQuery({ queryKey: ['imports'], queryFn: () => get<ImportBatch[]>('/api/import/batches') });

export function useUndoImport() {
  const invalidate = useInvalidateMoney();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => send<{ removed: number }>('DELETE', `/api/import/batches/${id}`),
    onSettled: () => {
      invalidate();
      qc.invalidateQueries({ queryKey: ['imports'] });
    },
  });
}

/* ---------- AI ---------- */

export const useAiStatus = () =>
  useQuery({ queryKey: ['ai', 'status'], queryFn: () => get<AiStatus>('/api/ai/status'), staleTime: 60_000 });

function useRefreshAiStatus() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['ai', 'status'] });
}

export function useAiParse() {
  const refresh = useRefreshAiStatus();
  return useMutation({
    mutationFn: (text: string) => send<AiParsedEntry>('POST', '/api/ai/parse', { text, tz: timeZone() }),
    onSettled: refresh,
  });
}

const reviewUrl = (date: string, extra: string) =>
  `/api/ai/review?date=${date}&tz=${encodeURIComponent(timeZone())}${extra}`;

/** The saved review for a month, if one was written (never spends an AI request). null = none yet. */
export function useSavedReview(date: string) {
  return useQuery({
    queryKey: ['ai', 'review', date],
    queryFn: async () => {
      try {
        return await get<AiReview>(reviewUrl(date, '&generate=false'));
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    staleTime: Infinity,
  });
}

/** Writes the review with AI (or rewrites it with refresh). Uses one AI request. */
export function useWriteReview() {
  const qc = useQueryClient();
  const refresh = useRefreshAiStatus();
  return useMutation({
    mutationFn: ({ date, again }: { date: string; again: boolean }) =>
      get<AiReview>(reviewUrl(date, again ? '&refresh=true' : '')),
    onSuccess: (review, { date }) => qc.setQueryData(['ai', 'review', date], review),
    onSettled: refresh,
  });
}

export function useAsk() {
  const refresh = useRefreshAiStatus();
  return useMutation({
    mutationFn: (body: { question: string; history: ChatTurn[] }) =>
      send<{ answer: string }>('POST', '/api/ai/ask', { ...body, tz: timeZone() }),
    onSettled: refresh,
  });
}

/* ---------- habits ---------- */

const tzParam = () => `tz=${encodeURIComponent(timeZone())}`;

export const useHabits = () =>
  useQuery({ queryKey: ['habits', 'list'], queryFn: () => get<Habit[]>(`/api/habits?${tzParam()}`) });

export function useHabitHistory(id: string, from: string, to: string) {
  return useQuery({
    queryKey: ['habits', 'history', id, from, to],
    queryFn: () => get<HabitHistory>(`/api/habits/${id}/history?from=${from}&to=${to}&${tzParam()}`),
  });
}

export function useSaveHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: HabitInput }) =>
      id ? send<Habit>('PUT', `/api/habits/${id}?${tzParam()}`, input) : send<Habit>('POST', `/api/habits?${tzParam()}`, input),
    onSettled: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => send<void>('DELETE', `/api/habits/${id}`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

export function useReorderHabits() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => send<void>('POST', '/api/habits/reorder', { ids }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

/**
 * Ticks / counts / skips a day. The screen updates at once; with no connection the tick
 * waits on the phone and is sent later.
 */
export function useLogHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (log: HabitLog): Promise<{ queued: boolean; habit?: Habit }> => {
      try {
        return { queued: false, habit: await sendHabitLog(log) as Habit };
      } catch (e) {
        if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
          await enqueueHabitLog(log);
          return { queued: true };
        }
        throw e;
      }
    },
    onMutate: async (log) => {
      void dismissHabitReminders(log.habitId); // ticked: its reminder can leave the shade
      await qc.cancelQueries({ queryKey: ['habits', 'list'] });
      const before = qc.getQueryData<Habit[]>(['habits', 'list']);
      qc.setQueryData<Habit[]>(['habits', 'list'], (list) =>
        list?.map((h) => {
          if (h.id !== log.habitId || h.today.day !== log.day) return h;
          const done = h.kind !== 'MONEY' && log.value >= h.today.target;
          const state = log.skipped ? 'SKIPPED' : done ? 'DONE' : h.kind === 'MONEY' ? h.today.state : 'PENDING';
          return { ...h, today: { ...h.today, value: log.value, skipped: log.skipped, state } };
        }),
      );
      return { before };
    },
    onSuccess: (res) => {
      if (res.habit) {
        const fresh = res.habit;
        qc.setQueryData<Habit[]>(['habits', 'list'], (list) => list?.map((h) => (h.id === fresh.id ? fresh : h)));
      }
    },
    onError: (_e, _log, ctx) => {
      if (ctx?.before) qc.setQueryData(['habits', 'list'], ctx.before);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['habits', 'history'] }),
  });
}
