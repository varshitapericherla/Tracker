import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCategories, useInsights, useTransactions } from '@/api/hooks';
import type { Transaction } from '@/api/types';
import { Screen, Muted } from '@/components/Screen';
import { EntryRow } from '@/components/EntryRow';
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

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of entries ?? []) {
      const key = isoDate(new Date(t.occurredAt));
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.entries()].map(([key, items]) => ({
      key,
      label: dayHeader(parseIsoDate(key)),
      total: items.filter((t) => byId.get(t.categoryId)?.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0),
      items,
    }));
  }, [entries, byId]);

  const spent = (entries ?? []).filter((t) => byId.get(t.categoryId)?.type === 'EXPENSE').reduce((s, t) => s + t.amount, 0);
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
    <Screen title="History">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {RANGES.map((r) => (
          <Chip key={r.id} label={r.label} selected={range === r.id} onPress={() => setRange(r.id)} />
        ))}
      </ScrollView>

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
          {g.items.map((t) => (
            <EntryRow key={t.id} t={t} category={byId.get(t.categoryId)} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontFamily: fonts.medium, fontSize: 13 },
  summaryValue: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 4, paddingHorizontal: 2 },
  groupLabel: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.6 },
});
