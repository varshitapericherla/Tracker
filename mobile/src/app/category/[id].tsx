import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useCategories, useInsights, useTransactions } from '@/api/hooks';
import { Screen, Muted } from '@/components/Screen';
import { EntryRow } from '@/components/EntryRow';
import { MergeSheet } from '@/components/MergeSheet';
import { BackHeader, Button, Card, ErrorText, Loading, ProgressBar } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { chartColor, fonts } from '@/theme/tokens';
import { isoDate, money, monthShort, MONTHS_LONG, parseIsoDate } from '@/lib/format';

export default function CategoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme, mode } = useTheme();
  const { data: categories, isLoading: catsLoading } = useCategories();
  const category = categories?.find((c) => c.id === id);
  const month = useInsights('MONTH', isoDate(new Date()));
  const [mergeOpen, setMergeOpen] = useState(false);

  // Six calendar months of this category, for the bar chart and the list.
  const sixMonthsAgo = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() - 5, 1);
  }, []);
  const history = useTransactions({ from: sixMonthsAgo, categoryId: id });

  const color = category ? chartColor(category.color, mode) : theme.accent;
  const thisPeriod = useMemo(() => {
    if (!month.data || !history.data) return [];
    const start = parseIsoDate(month.data.start).getTime();
    const end = parseIsoDate(month.data.end).getTime();
    return history.data.filter((t) => {
      const ts = new Date(t.occurredAt).getTime();
      return ts >= start && ts < end;
    });
  }, [month.data, history.data]);
  const spent = thisPeriod.reduce((s, t) => s + t.amount, 0);

  const bars = useMemo(() => {
    const now = new Date();
    const buckets = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      return { key: `${d.getFullYear()}-${d.getMonth()}`, label: monthShort(d.getMonth()), total: 0 };
    });
    for (const t of history.data ?? []) {
      const d = new Date(t.occurredAt);
      const b = buckets.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`);
      if (b) b.total += t.amount;
    }
    const max = Math.max(1, ...buckets.map((b) => b.total));
    return buckets.map((b, i) => ({ ...b, height: Math.max(4, (Math.max(0, b.total) / max) * 70), current: i === 5 }));
  }, [history.data]);

  if (catsLoading) return <Screen><Loading /></Screen>;
  if (!category) {
    return (
      <Screen>
        <BackHeader label="Back" />
        <ErrorText>This category no longer exists.</ErrorText>
      </Screen>
    );
  }

  const limit = category.monthlyLimit;
  const over = limit != null && spent > limit;
  const monthName = month.data ? MONTHS_LONG[parseIsoDate(month.data.start).getMonth()] : '';
  const daysLeft = month.data?.daysLeft ?? 0;

  return (
    <Screen>
      <BackHeader
        label="Back"
        right={
          <Pressable
            onPress={() => router.push({ pathname: '/category-edit', params: { id: category.id } })}
            accessibilityRole="button"
            style={[styles.editBtn, { backgroundColor: theme.card }]}
          >
            <Text style={[styles.editText, { color: theme.text }]}>Edit</Text>
          </Pressable>
        }
      />

      <View style={styles.hero}>
        <View style={[styles.heroEmoji, { backgroundColor: theme.card }]}>
          <Text style={{ fontSize: 30 }}>{category.emoji}</Text>
        </View>
        <View style={{ gap: 2 }}>
          <Text style={[styles.heroName, { color: theme.muted }]}>{category.name}</Text>
          <Text style={[styles.heroValue, { color: theme.text }]}>{money(spent)}</Text>
          <Text style={[styles.small, { color: theme.muted }]}>
            {thisPeriod.length} {thisPeriod.length === 1 ? 'entry' : 'entries'} · {monthName}
          </Text>
        </View>
      </View>

      <Card style={{ gap: 10 }}>
        {limit != null ? (
          <>
            <View style={styles.between}>
              <Text style={[styles.cardLabel, { color: theme.text }]}>Monthly limit</Text>
              <Text style={[styles.small, { color: theme.muted }]}>{money(spent)} of {money(limit)}</Text>
            </View>
            <ProgressBar fraction={spent / limit} color={over ? theme.danger : color} />
            <Text style={[styles.small, { color: over ? theme.danger : theme.muted }]}>
              {over
                ? `${money(spent - limit)} over the limit`
                : `${money(limit - spent)} left${daysLeft > 0 ? ` · about ${money(Math.floor((limit - spent) / daysLeft))} a day` : ''}`}
            </Text>
          </>
        ) : (
          <Pressable onPress={() => router.push({ pathname: '/category-edit', params: { id: category.id } })} accessibilityRole="button">
            <Text style={[styles.cardLabel, { color: theme.text }]}>No monthly limit</Text>
            <Text style={[styles.small, { color: theme.muted, marginTop: 2 }]}>Tap to set one and get warned before you overspend.</Text>
          </Pressable>
        )}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={[styles.cardLabel, { color: theme.text }]}>Last 6 months</Text>
        <View style={styles.bars} accessibilityLabel={bars.map((b) => `${b.label} ${money(b.total)}`).join(', ')}>
          {bars.map((b) => (
            <View key={b.key} style={styles.barCol}>
              <View style={{ width: '100%', height: b.height, borderRadius: 8, backgroundColor: b.current ? color : theme.card2 }} />
              <Text style={[styles.barLabel, { color: theme.muted }]}>{b.label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Button label="Merge into another category…" kind="outline" onPress={() => setMergeOpen(true)} />

      <Text style={[styles.cardLabel, { color: theme.muted, marginTop: 6 }]}>THIS MONTH</Text>
      {history.isLoading ? <Loading /> : null}
      {!history.isLoading && thisPeriod.length === 0 ? <Muted>No entries this month.</Muted> : null}
      {thisPeriod.map((t) => (
        <EntryRow key={t.id} t={t} category={category} showEmoji={false} />
      ))}

      <MergeSheet source={category} visible={mergeOpen} onClose={() => setMergeOpen(false)} onMerged={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  editBtn: { paddingHorizontal: 16, height: 40, borderRadius: 20, justifyContent: 'center' },
  editText: { fontFamily: fonts.bold, fontSize: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heroEmoji: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  heroName: { fontFamily: fonts.bold, fontSize: 15 },
  heroValue: { fontFamily: fonts.extrabold, fontSize: 32, letterSpacing: -0.8 },
  small: { fontFamily: fonts.medium, fontSize: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabel: { fontFamily: fonts.bold, fontSize: 13 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 92 },
  barCol: { flex: 1, alignItems: 'center', gap: 6 },
  barLabel: { fontFamily: fonts.semibold, fontSize: 11 },
});
