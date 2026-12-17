import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Screen, Muted } from '@/components/Screen';
import { Card, ErrorText, Loading, SectionLabel, SlowHint } from '@/components/ui';
import { useHabits, useLogHabit } from '@/api/hooks';
import type { DayState, Habit } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { inToday, progressLine, STARTERS, streakText } from '@/lib/habits';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** A ring that fills from the top. children sit in the middle. */
function Ring({ size, stroke, fraction, children, track }: { size: number; stroke: number; fraction: number; children?: React.ReactNode; track?: string }) {
  const { theme } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? theme.card2} strokeWidth={stroke} fill="none" />
        {f > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={theme.accent}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c * f} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

/** How far a habit is today, 0..1 (for its little ring). */
function progress(h: Habit): number {
  const t = h.today;
  if (t.state === 'DONE' || t.skipped) return 1;
  if (h.stats.periodTarget) return (h.stats.periodDone ?? 0) / h.stats.periodTarget;
  return t.target > 0 ? t.value / t.target : 0;
}

const counts = (s: DayState) => s === 'DONE' || s === 'MISSED' || s === 'PARTIAL' || s === 'PENDING';

/** The control on the right of a row: tick, +1, or the money verdict. */
function Control({ h }: { h: Habit }) {
  const { theme } = useTheme();
  const log = useLogHabit();
  const t = h.today;
  const set = (value: number) => log.mutate({ habitId: h.id, day: t.day, value, skipped: false });

  if (t.skipped) return <Text style={[styles.badge, { color: theme.muted }]}>Skipped</Text>;

  if (h.kind === 'MONEY') {
    const ok = t.state === 'DONE';
    const bad = t.state === 'MISSED';
    return (
      <View style={[styles.tick, { backgroundColor: ok ? theme.accent : bad ? theme.danger : theme.card2 }]}>
        <Text style={[styles.tickText, { color: ok ? theme.onAccent : bad ? theme.bg : theme.muted }]}>{ok ? '✓' : bad ? '✗' : '–'}</Text>
      </View>
    );
  }

  if (h.kind === 'COUNT') {
    const full = t.value >= t.target;
    return (
      <Pressable
        onPress={() => set(t.value + 1)}
        onLongPress={() => t.value > 0 && set(t.value - 1)}
        accessibilityLabel={`One more ${h.name}, ${t.value} of ${t.target}. Hold to take one off`}
        style={[styles.tick, { backgroundColor: full ? theme.accent : theme.card2 }]}
      >
        <Text style={[styles.tickText, { color: full ? theme.onAccent : theme.text }]}>{full ? '✓' : '+'}</Text>
      </Pressable>
    );
  }

  const done = t.state === 'DONE';
  return (
    <Pressable
      onPress={() => set(done ? 0 : 1)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={h.name}
      style={[styles.tick, done ? { backgroundColor: theme.accent } : { borderWidth: 2, borderColor: theme.line }]}
    >
      {done ? <Text style={[styles.tickText, { color: theme.onAccent }]}>✓</Text> : null}
    </Pressable>
  );
}

function HabitRow({ h, dim }: { h: Habit; dim?: boolean }) {
  const { theme } = useTheme();
  const streak = streakText(h);
  return (
    <View style={[styles.row, { backgroundColor: theme.card, opacity: dim ? 0.55 : 1 }]}>
      <Pressable
        style={styles.rowMain}
        onPress={() => router.push({ pathname: '/habit/[id]', params: { id: h.id } })}
        accessibilityRole="link"
        accessibilityLabel={`${h.name}, ${progressLine(h)}`}
      >
        <Ring size={48} stroke={4} fraction={dim ? 0 : progress(h)}>
          <Text style={{ fontSize: 20 }}>{h.emoji}</Text>
        </Ring>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {h.name}
          </Text>
          <Text style={[styles.sub, { color: theme.muted }]} numberOfLines={1}>
            {progressLine(h)}
          </Text>
        </View>
        {streak ? (
          <View style={[styles.streak, { backgroundColor: theme.card2 }]}>
            <Text style={[styles.streakText, { color: theme.text }]}>{streak}</Text>
          </View>
        ) : null}
      </Pressable>
      {dim ? null : <Control h={h} />}
    </View>
  );
}

export default function HabitsScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { data, isLoading, error } = useHabits();
  const habits = data ?? [];
  const today = habits.filter(inToday);
  const later = habits.filter((h) => !inToday(h));
  const doneToday = today.filter((h) => h.today.state === 'DONE' || h.today.skipped).length;

  // Last 7 days, oldest first: share of due habits done each day.
  const week = Array.from({ length: 7 }, (_, i) => {
    let due = 0;
    let done = 0;
    for (const h of habits) {
      const s = h.last7[i];
      if (!s) continue;
      if (counts(s)) due++;
      if (s === 'DONE') done++;
    }
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return { letter: DAY_LETTERS[d.getDay()], fraction: due ? done / due : 0, due, isToday: i === 6 };
  });
  const weekDue = week.reduce((s, d) => s + d.due, 0);
  const weekPct = weekDue ? Math.round((week.reduce((s, d) => s + d.fraction * d.due, 0) / weekDue) * 100) : null;
  const best = habits.reduce<Habit | null>((b, h) => (!b || h.stats.currentStreak > b.stats.currentStreak ? h : b), null);
  const months = habits.map((h) => h.stats.monthPercent).filter((p): p is number => p != null);
  const monthPct = months.length ? Math.round(months.reduce((a, b) => a + b, 0) / months.length) : null;

  const have = new Set(habits.map((h) => h.name.toLowerCase()));
  const starters = STARTERS.filter((s) => !have.has(s.input.name.toLowerCase()));

  return (
    <View style={{ flex: 1 }}>
      <Screen title="Habits">
        {isLoading ? (
          <>
            <Loading />
            <SlowHint active />
          </>
        ) : error ? (
          <ErrorText>{(error as Error).message}</ErrorText>
        ) : habits.length === 0 ? (
          <>
            <Card style={{ gap: 6 }}>
              <Text style={[styles.heroTitle, { color: theme.text }]}>Build habits that stick</Text>
              <Muted>Tap + to add one, or start from an idea below. Tick it each day and watch your streak grow.</Muted>
            </Card>
            <SectionLabel>IDEAS</SectionLabel>
            <View style={styles.ideas}>
              {starters.map((s) => (
                <Pressable
                  key={s.key}
                  onPress={() => router.push({ pathname: '/habit-edit', params: { preset: s.key } })}
                  accessibilityRole="button"
                  style={[styles.idea, { borderColor: theme.line }]}
                >
                  <Text style={{ fontSize: 15 }}>{s.input.emoji}</Text>
                  <Text style={[styles.ideaText, { color: theme.muted }]}>{s.label}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <>
            {/* At a glance: today, streak, week, month */}
            <Card style={styles.hero}>
              <Ring size={112} stroke={11} fraction={today.length ? doneToday / today.length : 0}>
                <Text style={[styles.heroNum, { color: theme.text }]}>
                  {doneToday}/{today.length}
                </Text>
                <Text style={[styles.heroLabel, { color: theme.muted }]}>today</Text>
              </Ring>
              <View style={styles.heroStats}>
                <View>
                  <Text style={[styles.statValue, { color: theme.text }]}>
                    🔥 {best?.stats.currentStreak ?? 0}
                  </Text>
                  <Text style={[styles.statLabel, { color: theme.muted }]} numberOfLines={1}>
                    {best && best.stats.currentStreak > 0 ? `best streak · ${best.name}` : 'best streak'}
                  </Text>
                </View>
                <View style={styles.twoStats}>
                  <View>
                    <Text style={[styles.statValue, { color: theme.text }]}>{weekPct == null ? '–' : `${weekPct}%`}</Text>
                    <Text style={[styles.statLabel, { color: theme.muted }]}>this week</Text>
                  </View>
                  <View>
                    <Text style={[styles.statValue, { color: theme.text }]}>{monthPct == null ? '–' : `${monthPct}%`}</Text>
                    <Text style={[styles.statLabel, { color: theme.muted }]}>this month</Text>
                  </View>
                </View>
              </View>
            </Card>

            {/* Last 7 days */}
            <Card style={styles.weekCard}>
              {week.map((d, i) => (
                <View key={i} style={styles.weekDay} accessibilityLabel={`${d.letter}: ${Math.round(d.fraction * 100)}% done`}>
                  <Ring size={34} stroke={5} fraction={d.fraction} track={theme.card2}>
                    {d.fraction >= 1 ? <Text style={[styles.weekTick, { color: theme.accent }]}>✓</Text> : null}
                  </Ring>
                  <Text style={[styles.weekLetter, { color: d.isToday ? theme.text : theme.muted, fontFamily: d.isToday ? fonts.extrabold : fonts.semibold }]}>
                    {d.letter}
                  </Text>
                </View>
              ))}
            </Card>

            {today.length > 0 ? <SectionLabel>TODAY</SectionLabel> : null}
            {today.map((h) => (
              <HabitRow key={h.id} h={h} />
            ))}

            {later.length > 0 ? <SectionLabel>NOT TODAY</SectionLabel> : null}
            {later.map((h) => (
              <HabitRow key={h.id} h={h} dim />
            ))}
            <Text style={[styles.tip, { color: theme.muted }]}>Tip: tap a habit for its calendar and streaks. Hold + to take one off.</Text>
          </>
        )}
      </Screen>

      {/* Small round + : new habit */}
      <Pressable
        onPress={() => router.push('/habit-edit')}
        accessibilityRole="button"
        accessibilityLabel="New habit"
        style={[styles.fab, { backgroundColor: theme.accent, bottom: insets.bottom + 100 }]}
      >
        <Text style={[styles.fabText, { color: theme.onAccent }]}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 18, borderRadius: 26, padding: 18 },
  heroTitle: { fontFamily: fonts.extrabold, fontSize: 18 },
  heroNum: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  heroLabel: { fontFamily: fonts.semibold, fontSize: 11, marginTop: -2 },
  heroStats: { flex: 1, gap: 14 },
  twoStats: { flexDirection: 'row', gap: 22 },
  statValue: { fontFamily: fonts.extrabold, fontSize: 20 },
  statLabel: { fontFamily: fonts.medium, fontSize: 12 },
  weekCard: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderRadius: 22 },
  weekDay: { alignItems: 'center', gap: 6 },
  weekTick: { fontFamily: fonts.extrabold, fontSize: 12 },
  weekLetter: { fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, paddingRight: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  name: { fontFamily: fonts.bold, fontSize: 16 },
  sub: { fontFamily: fonts.medium, fontSize: 13, marginTop: 2 },
  streak: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  streakText: { fontFamily: fonts.bold, fontSize: 12 },
  tick: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  tickText: { fontFamily: fonts.extrabold, fontSize: 19 },
  badge: { fontFamily: fonts.semibold, fontSize: 13 },
  tip: { fontFamily: fonts.medium, fontSize: 12, textAlign: 'center', marginTop: 4, marginBottom: 40 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderStyle: 'dashed' },
  ideaText: { fontFamily: fonts.semibold, fontSize: 13 },
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  fabText: { fontFamily: fonts.extrabold, fontSize: 28, marginTop: -2 },
});
