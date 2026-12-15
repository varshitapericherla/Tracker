import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useHabitHistory, useLogHabit } from '@/api/hooks';
import type { DayState, Habit } from '@/api/types';
import { Screen, Muted } from '@/components/Screen';
import { BackHeader, Button, Card, EmojiCircle, ErrorText, Loading, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { isoDate, MONTHS_LONG, parseIsoDate } from '@/lib/format';
import { progressLine } from '@/lib/habits';

const MONTHS_SHOWN = 4;

function Stat({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  return (
    <Card style={styles.stat}>
      <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: theme.muted }]}>{label}</Text>
    </Card>
  );
}

const unitLabel = (h: Habit, n: number) =>
  h.stats.streakUnit === 'days' ? (n === 1 ? 'day' : 'days') : h.stats.streakUnit === 'weeks' ? (n === 1 ? 'week' : 'weeks') : n === 1 ? 'month' : 'months';

function Month({ year, month, states, onDay, canTap }: {
  year: number;
  month: number;
  states: Map<string, { state: DayState; value: number }>;
  onDay: (day: string) => void;
  canTap: boolean;
}) {
  const { theme } = useTheme();
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const color = (s?: DayState) => {
    switch (s) {
      case 'DONE':
        return { backgroundColor: theme.accent };
      case 'PARTIAL':
        return { backgroundColor: theme.accent, opacity: 0.45 };
      case 'MISSED':
        return { backgroundColor: theme.card2, borderWidth: 1.5, borderColor: theme.danger };
      case 'SKIPPED':
        return { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: theme.line, borderStyle: 'dashed' as const };
      case 'PENDING':
        return { backgroundColor: theme.card2, borderWidth: 1.5, borderColor: theme.text };
      case 'OPEN':
        return { backgroundColor: theme.card2 };
      default:
        return { backgroundColor: theme.card2, opacity: 0.35 };
    }
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.monthName, { color: theme.text }]}>
        {MONTHS_LONG[month]} {year}
      </Text>
      <View style={styles.grid}>
        {cells.map((d, i) => {
          if (d == null) return <View key={i} style={styles.cell} />;
          const key = isoDate(new Date(year, month, d));
          const s = states.get(key);
          const done = s?.state === 'DONE';
          const tappable = canTap && s && ['DONE', 'MISSED', 'PARTIAL', 'PENDING', 'OPEN'].includes(s.state);
          return (
            <View key={i} style={styles.cell}>
              <Pressable
                disabled={!tappable}
                onPress={() => onDay(key)}
                accessibilityLabel={`${d} ${MONTHS_LONG[month]}: ${s?.state.toLowerCase().replace('_', ' ') ?? 'no data'}`}
                style={[styles.cellBox, color(s?.state)]}
              >
                <Text style={[styles.cellText, { color: done ? theme.onAccent : theme.muted }]}>{d}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default function HabitDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const now = new Date();
  const from = isoDate(new Date(now.getFullYear(), now.getMonth() - (MONTHS_SHOWN - 1), 1));
  const to = isoDate(now);
  const { data, isLoading, error } = useHabitHistory(id, from, to);
  const log = useLogHabit();

  if (isLoading) return <Screen><BackHeader label="Habits" /><Loading /></Screen>;
  if (error || !data) return <Screen><BackHeader label="Habits" /><ErrorText>{(error as Error)?.message ?? 'Habit not found'}</ErrorText></Screen>;

  const h = data.habit;
  const t = h.today;
  const states = new Map(data.days.map((d) => [d.day, { state: d.state, value: d.value }]));
  const set = (day: string, value: number, skipped = false) => log.mutate({ habitId: h.id, day, value, skipped });
  const tapDay = (day: string) => {
    const s = states.get(day);
    if (!s) return;
    set(day, s.state === 'DONE' ? 0 : t.target);
  };
  const started = parseIsoDate(h.startDate);
  // Newest month first; months before the habit started are left out.
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }).filter((m, i) => i === 0 || new Date(m.year, m.month + 1, 0) >= started);

  return (
    <Screen>
      <BackHeader
        label="Habits"
        right={
          <Pressable onPress={() => router.push({ pathname: '/habit-edit', params: { id: h.id } })} accessibilityRole="button" hitSlop={8}>
            <Text style={[styles.edit, { color: theme.text }]}>Edit</Text>
          </Pressable>
        }
      />
      <View style={styles.head}>
        <EmojiCircle emoji={h.emoji} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>{h.name}</Text>
          <Muted>
            {h.scheduleText}
            {h.reminders.length ? ` · reminders ${h.reminders.join(', ')}` : ''}
          </Muted>
        </View>
      </View>

      <View style={styles.stats}>
        <Stat label="Current streak" value={`${h.stats.currentStreak} ${unitLabel(h, h.stats.currentStreak)}`} />
        <Stat label="Best streak" value={`${h.stats.bestStreak} ${unitLabel(h, h.stats.bestStreak)}`} />
        <Stat label="This month" value={h.stats.monthPercent == null ? '–' : `${h.stats.monthPercent}%`} />
      </View>

      <Card style={{ gap: 10 }}>
        <Text style={[styles.todayTitle, { color: theme.text }]}>Today</Text>
        <Muted>{t.due ? progressLine(h) : 'Not one of its days.'}</Muted>
        {t.due && !t.skipped && h.kind === 'CHECK' ? (
          <Button label={t.state === 'DONE' ? 'Undo' : 'Mark done'} kind={t.state === 'DONE' ? 'outline' : 'primary'} onPress={() => set(t.day, t.state === 'DONE' ? 0 : 1)} />
        ) : null}
        {t.due && !t.skipped && h.kind === 'COUNT' ? (
          <View style={styles.countRow}>
            <Pressable onPress={() => set(t.day, Math.max(0, t.value - 1))} accessibilityLabel="One less" style={[styles.countBtn, { backgroundColor: theme.card2 }]}>
              <Text style={[styles.countSign, { color: theme.text }]}>−</Text>
            </Pressable>
            <Text style={[styles.countValue, { color: theme.text }]}>
              {t.value} / {t.target}
            </Text>
            <Pressable onPress={() => set(t.day, t.value + 1)} accessibilityLabel="One more" style={[styles.countBtn, { backgroundColor: theme.accent }]}>
              <Text style={[styles.countSign, { color: theme.onAccent }]}>+</Text>
            </Pressable>
          </View>
        ) : null}
        {t.due ? (
          <Button
            label={t.skipped ? 'Don’t skip today' : 'Skip today (keeps the streak)'}
            kind="outline"
            onPress={() => set(t.day, t.skipped ? 0 : t.value, !t.skipped)}
          />
        ) : null}
      </Card>

      <SectionLabel>HISTORY</SectionLabel>
      <Muted>
        {h.kind === 'MONEY'
          ? 'Worked out from your entries.'
          : 'Tap a past day to tick or untick it.'}{' '}
        Started {started.getDate()} {MONTHS_LONG[started.getMonth()]}.
      </Muted>
      {months.map((m) => (
        <Month key={`${m.year}-${m.month}`} {...m} states={states} onDay={tapDay} canTap={h.kind !== 'MONEY'} />
      ))}
      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: theme.accent }]} />
        <Text style={[styles.legendText, { color: theme.muted }]}>Done</Text>
        <View style={[styles.dot, { backgroundColor: theme.card2, borderWidth: 1.5, borderColor: theme.danger }]} />
        <Text style={[styles.legendText, { color: theme.muted }]}>Missed</Text>
        <View style={[styles.dot, { borderWidth: 1.5, borderColor: theme.line, borderStyle: 'dashed' }]} />
        <Text style={[styles.legendText, { color: theme.muted }]}>Skipped</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  edit: { fontFamily: fonts.bold, fontSize: 15 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { fontFamily: fonts.extrabold, fontSize: 24, letterSpacing: -0.4 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, padding: 12, gap: 2 },
  statValue: { fontFamily: fonts.extrabold, fontSize: 17 },
  statLabel: { fontFamily: fonts.medium, fontSize: 12 },
  todayTitle: { fontFamily: fonts.extrabold, fontSize: 17 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  countBtn: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  countSign: { fontFamily: fonts.extrabold, fontSize: 24 },
  countValue: { fontFamily: fonts.extrabold, fontSize: 22, minWidth: 80, textAlign: 'center' },
  monthName: { fontFamily: fonts.bold, fontSize: 14, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 3 },
  cellBox: { flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontFamily: fonts.semibold, fontSize: 11 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  dot: { width: 14, height: 14, borderRadius: 5 },
  legendText: { fontFamily: fonts.medium, fontSize: 12, marginRight: 8 },
});
