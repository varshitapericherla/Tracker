import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAiStatus, useInsights } from '@/api/hooks';
import { AiBotButton } from '@/components/AiBotButton';
import { TAGS, type PeriodKind } from '@/api/types';
import { Screen, Muted } from '@/components/Screen';
import { Donut } from '@/components/Donut';
import { Card, Chevron, EmojiCircle, ErrorText, Loading, ProgressBar, Segmented } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { chartColor, chartColors, fonts } from '@/theme/tokens';
import { addDays, isoDate, money, monthShort, MONTHS_LONG, parseIsoDate } from '@/lib/format';

const PERIODS = [
  { id: 'WEEK', label: 'Week' },
  { id: 'MONTH', label: 'Month' },
  { id: 'YEAR', label: 'Year' },
] as const;

function periodTitle(kind: PeriodKind, start: string, end: string) {
  const s = parseIsoDate(start);
  const e = addDays(parseIsoDate(end), -1);
  if (kind === 'YEAR') return String(s.getFullYear());
  if (kind === 'MONTH' && s.getDate() === 1) return MONTHS_LONG[s.getMonth()];
  return `${s.getDate()} ${monthShort(s.getMonth())} – ${e.getDate()} ${monthShort(e.getMonth())}`;
}

export default function InsightsScreen() {
  const { theme, mode } = useTheme();
  const [kind, setKind] = useState<PeriodKind>('MONTH');
  const [anchor, setAnchor] = useState(new Date());
  const { data, isLoading, error } = useInsights(kind, isoDate(anchor));

  const shift = (dir: -1 | 1) => {
    if (!data) return;
    setAnchor(dir < 0 ? addDays(parseIsoDate(data.start), -1) : parseIsoDate(data.end));
  };
  const isCurrent = data ? new Date() < parseIsoDate(data.end) : true;

  const tagColors = [chartColors[mode][1], chartColors[mode][2], chartColors[mode][0], chartColors[mode][3]];
  const { data: ai } = useAiStatus();
  const tagTotal = data ? TAGS.reduce((s, t) => s + data.byTag[t.id], 0) + data.untagged : 0;
  const diff = data ? data.spent - data.previousSpentSoFar : 0;

  return (
    <View style={{ flex: 1 }}>
    <Screen>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Insights</Text>
        <View style={styles.periodNav}>
          <Pressable onPress={() => shift(-1)} accessibilityLabel="Previous period" style={styles.navBtn}>
            <Chevron color={theme.muted} dir="left" size={18} />
          </Pressable>
          <Text style={[styles.periodText, { color: theme.muted }]}>{data ? periodTitle(kind, data.start, data.end) : ' '}</Text>
          <Pressable onPress={() => !isCurrent && shift(1)} accessibilityLabel="Next period" style={[styles.navBtn, { opacity: isCurrent ? 0.3 : 1 }]}>
            <Chevron color={theme.muted} size={18} />
          </Pressable>
        </View>
      </View>

      <Segmented options={PERIODS} value={kind} onChange={(k) => { setKind(k); setAnchor(new Date()); }} />

      <ErrorText>{error?.message}</ErrorText>
      {isLoading || !data ? (
        <Loading />
      ) : (
        <>
          <Card style={{ alignItems: 'center', gap: 16, padding: 20, borderRadius: 26 }}>
            <Donut
              slices={data.byCategory.map((c) => ({ value: c.spent, color: chartColor(c.color, mode) }))}
              label={`Spent ${money(data.spent)}. ` + data.byCategory.map((c) => `${c.name} ${money(c.spent)}`).join(', ')}
            >
              <Text style={[styles.small, { color: theme.muted }]}>Spent</Text>
              <Text style={[styles.big, { color: theme.text }]}>{money(data.spent)}</Text>
              {data.budget ? <Text style={[styles.small, { color: theme.muted }]}>of {money(data.budget)}</Text> : null}
            </Donut>

            {kind === 'MONTH' && data.budget != null ? (
              <View style={styles.stats}>
                <View style={[styles.stat, { backgroundColor: theme.card2 }]}>
                  <Text style={[styles.small, { color: theme.muted }]}>Budget left</Text>
                  <Text style={[styles.statValue, { color: (data.budgetLeft ?? 0) < 0 ? theme.danger : theme.text }]}>
                    {money(data.budgetLeft ?? 0)}
                    <Text style={[styles.small, { color: theme.muted }]}> / {money(data.budget)}</Text>
                  </Text>
                </View>
                <View style={[styles.stat, { backgroundColor: theme.card2 }]}>
                  <Text style={[styles.small, { color: theme.muted }]}>Safe to spend</Text>
                  <Text style={[styles.statValue, { color: theme.text }]}>
                    {data.safeToSpendPerDay != null ? money(data.safeToSpendPerDay) : '—'}
                    <Text style={[styles.small, { color: theme.muted }]}> /day</Text>
                  </Text>
                </View>
              </View>
            ) : null}

            {kind === 'MONTH' && data.budget == null ? (
              <Pressable onPress={() => router.push('/profile')} accessibilityRole="link">
                <Text style={[styles.note, { color: theme.text, textDecorationLine: 'underline' }]}>Set a monthly budget</Text>
              </Pressable>
            ) : null}

            {data.previousSpentSoFar > 0 || data.spent > 0 ? (
              <Text style={[styles.note, { color: theme.muted }]}>
                {diff === 0
                  ? 'Same as this point last ' + kind.toLowerCase() + '.'
                  : `${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than this point last ${kind.toLowerCase()}.`}
              </Text>
            ) : null}
          </Card>

          {data.owedToYou != null && data.owedToYou !== 0 ? (
            <Card style={styles.owed}>
              <Text style={[styles.rowName, { color: theme.text }]}>🤝  Pending to get back</Text>
              <Text style={[styles.rowName, { color: theme.text }]}>{money(data.owedToYou)}</Text>
            </Card>
          ) : null}

          {ai?.enabled && kind === 'MONTH' ? (
            <View style={styles.aiRow}>
              {kind === 'MONTH' ? (
                <Pressable
                  onPress={() => router.push({ pathname: '/review', params: { date: data.start } })}
                  accessibilityRole="button"
                  style={[styles.aiPill, { backgroundColor: theme.card }]}
                >
                  <Text style={[styles.aiText, { color: theme.text }]}>✨  Monthly review</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <Card style={{ paddingVertical: 8, borderRadius: 26 }}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>By category</Text>
            {data.byCategory.length === 0 ? <View style={{ paddingVertical: 12 }}><Muted>No spending in this period yet.</Muted></View> : null}
            {data.byCategory.map((c, i) => {
              const over = c.limit != null && c.spent > c.limit;
              const fraction = c.limit ? c.spent / c.limit : data.spent > 0 ? c.spent / data.spent : 0;
              const note = c.limit == null
                ? `${data.spent > 0 ? Math.round((c.spent / data.spent) * 100) : 0}% of spending · ${c.entries} ${c.entries === 1 ? 'entry' : 'entries'}`
                : over
                  ? `${money(c.spent - c.limit)} over your ${money(c.limit)} limit`
                  : `${money(c.limit - c.spent)} left of ${money(c.limit)}`;
              return (
                <Pressable
                  key={c.categoryId}
                  onPress={() => router.push({ pathname: '/category/[id]', params: { id: c.categoryId } })}
                  accessibilityRole="link"
                  style={[styles.catRow, i > 0 && { borderTopWidth: 1, borderTopColor: theme.card2 }]}
                >
                  <View style={styles.catTop}>
                    <EmojiCircle emoji={c.emoji} size={36} onCard />
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text style={[styles.rowName, { color: theme.text }]}>{c.name}</Text>
                      <Text style={[styles.rowNote, { color: over ? theme.danger : theme.muted }]}>{note}</Text>
                    </View>
                    <Text style={[styles.rowName, { color: theme.text }]}>{money(c.spent)}</Text>
                    <Chevron color={theme.muted} />
                  </View>
                  <View style={{ marginLeft: 46 }}>
                    <ProgressBar fraction={over ? 1 : fraction} color={over ? theme.danger : chartColor(c.color, mode)} height={6} />
                  </View>
                </Pressable>
              );
            })}
          </Card>

          {tagTotal > 0 ? (
            <Card style={{ gap: 12, borderRadius: 26 }}>
              <Text style={[styles.cardTitle, { color: theme.text, marginTop: 0 }]}>How you spent</Text>
              <View style={styles.splitBar}>
                {TAGS.map((t, i) => data.byTag[t.id] > 0 ? <View key={t.id} style={{ flex: data.byTag[t.id], backgroundColor: tagColors[i] }} /> : null)}
                {data.untagged > 0 ? <View style={{ flex: data.untagged, backgroundColor: theme.card2 }} /> : null}
              </View>
              <View style={styles.legend}>
                {TAGS.map((t, i) => (
                  <View key={t.id} style={styles.legendItem}>
                    <View style={[styles.dot, { backgroundColor: tagColors[i] }]} />
                    <Text style={[styles.legendName, { color: theme.text }]}>{t.label}</Text>
                    <Text style={[styles.legendPct, { color: theme.muted }]}>{Math.round((data.byTag[t.id] / tagTotal) * 100)}%</Text>
                  </View>
                ))}
              </View>
              {data.untagged > 0 ? <Muted>{money(data.untagged)} isn't tagged yet.</Muted> : null}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
    <AiBotButton />
    </View>
  );
}

const styles = StyleSheet.create({
  aiRow: { flexDirection: 'row', gap: 8 },
  aiPill: { flex: 1, height: 48, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  aiText: { fontFamily: fonts.bold, fontSize: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.extrabold, fontSize: 28, letterSpacing: -0.5 },
  periodNav: { flexDirection: 'row', alignItems: 'center' },
  navBtn: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  periodText: { fontFamily: fonts.semibold, fontSize: 13 },
  small: { fontFamily: fonts.medium, fontSize: 12 },
  big: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  stats: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  stat: { flex: 1, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, gap: 2 },
  statValue: { fontFamily: fonts.extrabold, fontSize: 20 },
  note: { fontFamily: fonts.medium, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  owed: { flexDirection: 'row', justifyContent: 'space-between' },
  cardTitle: { fontFamily: fonts.bold, fontSize: 15, marginTop: 10, marginBottom: 4 },
  catRow: { paddingVertical: 12, gap: 8 },
  catTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowName: { fontFamily: fonts.bold, fontSize: 15 },
  rowNote: { fontFamily: fonts.medium, fontSize: 12 },
  splitBar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  legendItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendName: { fontFamily: fonts.semibold, fontSize: 13 },
  legendPct: { fontFamily: fonts.medium, fontSize: 13, marginLeft: 'auto' },
});
