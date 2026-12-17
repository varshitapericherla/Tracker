import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCategories, useDeleteTransaction, useDeleteTransactions, useInsights, useMoveTransactions, useTransactions } from '@/api/hooks';
import { countsAsSpending, type Transaction } from '@/api/types';
import { Screen, Muted } from '@/components/Screen';
import { EntryRow } from '@/components/EntryRow';
import { SwipeRow } from '@/components/SwipeRow';
import { CategorySheet } from '@/components/CategorySheet';
import { AiBotButton } from '@/components/AiBotButton';
import { usePendingEntries } from '@/offline/queue';
import { Card, Chip, ErrorText, Loading, ProgressBar } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { addDays, dayHeader, entryAmount, isoDate, money, MONTHS_LONG, parseIsoDate, startOfDay } from '@/lib/format';

type Range = 'today' | 'week' | 'month' | 'all';
const RANGES: { id: Range; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'all', label: 'All' },
];

export default function HistoryScreen() {
  const { theme } = useTheme();
  const [range, setRange] = useState<Range>('month');
  const today = isoDate(new Date());
  const month = useInsights('MONTH', today);

  // Month follows the budget cycle, so take its exact dates from the server.
  const { from, to } = useMemo(() => {
    const now = new Date();
    if (range === 'today') return { from: startOfDay(now), to: addDays(startOfDay(now), 1) };
    if (range === 'week') {
      const monday = addDays(startOfDay(now), -((now.getDay() + 6) % 7));
      return { from: monday, to: addDays(monday, 7) };
    }
    if (range === 'month' && month.data) return { from: parseIsoDate(month.data.start), to: parseIsoDate(month.data.end) };
    return { from: undefined, to: undefined };
  }, [range, month.data]);

  const waitingForMonth = range === 'month' && !month.data;
  const { data: entries, isLoading, error } = useTransactions({ from, to, enabled: !waitingForMonth });
  const { data: categories = [] } = useCategories();
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const insets = useSafeAreaInsets();

  // Entries saved offline show up right away, marked "waiting to sync".
  const queued = usePendingEntries();
  const pendingIds = useMemo(() => new Set(queued.map((q) => q.clientId)), [queued]);
  const shown = useMemo(() => {
    const onServer = new Set((entries ?? []).map((t) => t.clientId));
    const local: Transaction[] = queued
      .filter((q) => !onServer.has(q.clientId))
      .filter((q) => {
        const at = new Date(q.occurredAt);
        return (!from || at >= from) && (!to || at < to);
      })
      .map((q) => ({
        id: q.clientId,
        clientId: q.clientId,
        categoryId: q.categoryId,
        amount: q.amount,
        occurredAt: q.occurredAt,
        note: q.note ?? null,
        tag: q.tag ?? null,
        source: 'MANUAL',
      }));
    return [...local, ...(entries ?? [])].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }, [entries, queued, from, to]);

  // Select several entries (long-press or "Select") to move or delete them together.
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const selecting = selected !== null;
  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [moveOpen, setMoveOpen] = useState(false);
  const [confirmDeleteMany, setConfirmDeleteMany] = useState(false);
  const [message, setMessage] = useState('');
  const move = useMoveTransactions();
  const removeMany = useDeleteTransactions();
  const removeOne = useDeleteTransaction();
  const count = selected?.size ?? 0;
  const endSelect = () => {
    setSelected(null);
    setConfirmDeleteMany(false);
  };

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of shown) {
      const key = isoDate(new Date(t.occurredAt));
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()].map(([key, items]) => ({
      key,
      label: dayHeader(parseIsoDate(key)),
      total: items.filter((t) => countsAsSpending(byId.get(t.categoryId)?.type)).reduce((s, t) => s + t.amount, 0),
      items,
    }));
  }, [shown, byId]);

  const spent = shown.filter((t) => countsAsSpending(byId.get(t.categoryId)?.type)).reduce((s, t) => s + t.amount, 0);
  const budget = range === 'month' ? month.data?.budget : null;
  const label =
    range === 'month' && month.data
      ? `Spent in ${MONTHS_LONG[parseIsoDate(month.data.start).getMonth()]}`
      : range === 'today'
        ? 'Spent today'
        : range === 'week'
          ? 'Spent this week'
          : 'Spent in total';

  return (
    <View style={{ flex: 1 }}>
    <Screen title="History">
      <View style={styles.topRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ flex: 1 }}>
          {RANGES.map((r) => (
            <Chip key={r.id} label={r.label} selected={range === r.id} onPress={() => setRange(r.id)} />
          ))}
        </ScrollView>
        {shown.length > 0 ? (
          <Pressable onPress={() => (selecting ? endSelect() : setSelected(new Set()))} accessibilityRole="button" hitSlop={8}>
            <Text style={[styles.selectText, { color: theme.text }]}>{selecting ? 'Done' : 'Select'}</Text>
          </Pressable>
        ) : null}
      </View>
      {message ? <Muted>{message}</Muted> : null}

      <Card style={{ gap: 8 }}>
        <View style={styles.summaryTop}>
          <Text style={[styles.summaryLabel, { color: theme.muted }]}>{label}</Text>
          {budget ? <Text style={[styles.summaryLabel, { color: theme.muted }]}>of {money(budget)}</Text> : null}
        </View>
        <Text style={[styles.summaryValue, { color: theme.text }]}>{money(spent)}</Text>
        {budget ? <ProgressBar fraction={spent / budget} color={spent > budget ? theme.danger : theme.accent} /> : null}
      </Card>

      <ErrorText>{error?.message}</ErrorText>
      {isLoading || waitingForMonth ? <Loading /> : null}
      {!isLoading && !waitingForMonth && groups.length === 0 ? (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
          <Muted>Nothing logged {range === 'all' ? 'yet' : 'in this period'}. Add an expense from Home.</Muted>
        </View>
      ) : null}

      {groups.map((g) => (
        <View key={g.key}>
          <View style={styles.groupHeader}>
            <Text style={[styles.groupLabel, { color: theme.muted }]}>{g.label}</Text>
            <Text style={[styles.groupLabel, { color: theme.muted }]}>{entryAmount(g.total)}</Text>
          </View>
          {g.items.map((t) => {
            const pending = pendingIds.has(t.id);
            return (
              <SwipeRow
                key={t.id}
                disabled={selecting || pending}
                onEdit={() => router.push({ pathname: '/entry/[id]', params: { id: t.id } })}
                onDelete={() => removeOne.mutate(t.id, { onError: (e) => setMessage(e.message) })}
              >
                <EntryRow
                  t={t}
                  category={byId.get(t.categoryId)}
                  pending={pending}
                  selecting={selecting}
                  selected={selected?.has(t.id)}
                  onToggle={() => !pending && toggle(t.id)}
                  onLongPress={() => {
                    setMessage('');
                    setSelected(new Set([t.id]));
                  }}
                />
              </SwipeRow>
            );
          })}
        </View>
      ))}
    </Screen>

      {!selecting ? <AiBotButton /> : null}

      {selecting ? (
        <View style={[styles.selectBar, { bottom: insets.bottom + 92, backgroundColor: theme.text }]}>
          <Text style={[styles.selectCount, { color: theme.bg }]}>{count} selected</Text>
          <Pressable
            disabled={count === 0}
            onPress={() => setMoveOpen(true)}
            accessibilityRole="button"
            style={[styles.barButton, { backgroundColor: theme.accent, opacity: count ? 1 : 0.4 }]}
          >
            <Text style={[styles.barButtonText, { color: theme.onAccent }]}>Move</Text>
          </Pressable>
          <Pressable
            disabled={count === 0 || removeMany.isPending}
            onPress={() => {
              if (!confirmDeleteMany) return setConfirmDeleteMany(true);
              removeMany.mutate([...selected!], {
                onSuccess: (r) => {
                  setMessage(`Deleted ${r.count} ${r.count === 1 ? 'entry' : 'entries'}.`);
                  endSelect();
                },
                onError: (e) => setMessage(e.message),
              });
            }}
            accessibilityRole="button"
            style={[styles.barButton, { backgroundColor: theme.danger, opacity: count ? 1 : 0.4 }]}
          >
            <Text style={[styles.barButtonText, { color: '#fff' }]}>{confirmDeleteMany ? 'Sure?' : 'Delete'}</Text>
          </Pressable>
        </View>
      ) : null}

      <CategorySheet
        visible={moveOpen}
        title={`Move ${count} ${count === 1 ? 'entry' : 'entries'} to…`}
        sub="They keep their amount, date and note. Only the category changes."
        actionLabel={(c) => `Move to ${c.name}`}
        loading={move.isPending}
        error={move.error?.message}
        onClose={() => setMoveOpen(false)}
        onConfirm={(c) =>
          move.mutate(
            { ids: [...(selected ?? [])], categoryId: c.id },
            {
              onSuccess: (r) => {
                setMoveOpen(false);
                setMessage(`Moved ${r.count} ${r.count === 1 ? 'entry' : 'entries'} to ${c.emoji} ${c.name}.`);
                endSelect();
              },
            },
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  selectText: { fontFamily: fonts.bold, fontSize: 14 },
  selectBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    paddingLeft: 18,
    borderRadius: 999,
  },
  selectCount: { flex: 1, fontFamily: fonts.bold, fontSize: 14 },
  barButton: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
  barButtonText: { fontFamily: fonts.bold, fontSize: 14 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontFamily: fonts.medium, fontSize: 13 },
  summaryValue: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 4, paddingHorizontal: 2 },
  groupLabel: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.6 },
});
