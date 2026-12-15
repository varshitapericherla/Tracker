import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { Screen, Muted } from '@/components/Screen';
import { Card, EmojiCircle, ErrorText, Loading, SectionLabel, SlowHint } from '@/components/ui';
import { useHabits, useLogHabit } from '@/api/hooks';
import type { Habit } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { inToday, progressLine, STARTERS, streakText } from '@/lib/habits';

function Ring({ done, total }: { done: number; total: number }) {
  const { theme } = useTheme();
  const size = 96;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = total === 0 ? 0 : done / total;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.card2} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={theme.accent}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * frac} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={[styles.ringNum, { color: theme.text }]}>
        {done}/{total}
      </Text>
    </View>
  );
}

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
      <View style={[styles.verdict, { backgroundColor: ok ? theme.accent : bad ? theme.danger : theme.card2 }]}>
        <Text style={[styles.verdictText, { color: ok ? theme.onAccent : bad ? theme.bg : theme.muted }]}>{ok ? '✓' : bad ? '✗' : '–'}</Text>
      </View>
    );
  }

  if (h.kind === 'COUNT') {
    const full = t.value >= t.target;
    return (
      <View style={styles.counter}>
        {t.value > 0 ? (
          <Pressable onPress={() => set(t.value - 1)} hitSlop={6} accessibilityLabel={`One less ${h.name}`} style={[styles.small, { backgroundColor: theme.card2 }]}>
            <Text style={[styles.smallText, { color: theme.text }]}>−</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => set(t.value + 1)}
          accessibilityLabel={`One more ${h.name}, ${t.value} of ${t.target}`}
          style={[styles.tick, { backgroundColor: full ? theme.accent : theme.card2 }]}
        >
          <Text style={[styles.plus, { color: full ? theme.onAccent : theme.text }]}>{full ? '✓' : '+'}</Text>
        </Pressable>
      </View>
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
      {done ? <Text style={[styles.plus, { color: theme.onAccent }]}>✓</Text> : null}
    </Pressable>
  );
}

function HabitRow({ h, dim }: { h: Habit; dim?: boolean }) {
  const { theme } = useTheme();
  const streak = streakText(h);
  return (
    <View style={[styles.row, { backgroundColor: theme.card, opacity: dim ? 0.6 : 1 }]}>
      <Pressable
        style={styles.rowMain}
        onPress={() => router.push({ pathname: '/habit/[id]', params: { id: h.id } })}
        accessibilityRole="link"
        accessibilityLabel={`${h.name}, ${progressLine(h)}`}
      >
        <EmojiCircle emoji={h.emoji} onCard />
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {h.name}
          </Text>
          <Text style={[styles.sub, { color: theme.muted }]} numberOfLines={1}>
            {progressLine(h)}
            {streak ? `  ·  ${streak}` : ''}
          </Text>
        </View>
      </Pressable>
      {dim ? null : <Control h={h} />}
    </View>
  );
}

export default function HabitsScreen() {
  const { theme } = useTheme();
  const { data, isLoading, error } = useHabits();
  const habits = data ?? [];
  const today = habits.filter(inToday);
  const later = habits.filter((h) => !inToday(h));
  const done = today.filter((h) => h.today.state === 'DONE' || h.today.skipped).length;
  const best = habits.reduce<Habit | null>((b, h) => (!b || h.stats.currentStreak > b.stats.currentStreak ? h : b), null);
  const have = new Set(habits.map((h) => h.name.toLowerCase()));
  const starters = STARTERS.filter((s) => !have.has(s.input.name.toLowerCase()));

  return (
    <Screen title="Habits">
      {isLoading ? (
        <>
          <Loading />
          <SlowHint active />
        </>
      ) : error ? (
        <ErrorText>{(error as Error).message}</ErrorText>
      ) : (
        <>
          {habits.length > 0 ? (
            <Card style={styles.summary}>
              <Ring done={done} total={today.length} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.summaryTitle, { color: theme.text }]}>
                  {today.length === 0 ? 'Nothing due today' : done === today.length ? 'All done today 🎉' : `${done} of ${today.length} done today`}
                </Text>
                {best && best.stats.currentStreak > 0 ? (
                  <Muted>
                    Longest streak: {best.emoji} {best.name}, {streakText(best)?.replace('🔥 ', '')}
                  </Muted>
                ) : (
                  <Muted>Tick a habit to start a streak.</Muted>
                )}
              </View>
            </Card>
          ) : (
            <Card style={{ gap: 6 }}>
              <Text style={[styles.summaryTitle, { color: theme.text }]}>Build habits that stick</Text>
              <Muted>
                Tick off daily things like the gym or reading, or add money habits. Those tick themselves from your entries, like a
                no-spend day or staying under your daily budget.
              </Muted>
            </Card>
          )}

          {today.length > 0 ? <SectionLabel>TODAY</SectionLabel> : null}
          {today.map((h) => (
            <HabitRow key={h.id} h={h} />
          ))}

          {later.length > 0 ? <SectionLabel>NOT DUE TODAY</SectionLabel> : null}
          {later.map((h) => (
            <HabitRow key={h.id} h={h} dim />
          ))}

          <Pressable
            onPress={() => router.push('/habit-edit')}
            accessibilityRole="button"
            style={[styles.add, { borderColor: theme.line }]}
          >
            <Text style={[styles.addText, { color: theme.text }]}>+ New habit</Text>
          </Pressable>

          {starters.length > 0 ? (
            <>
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
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  summaryTitle: { fontFamily: fonts.extrabold, fontSize: 18 },
  ringNum: { fontFamily: fonts.extrabold, fontSize: 22 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, paddingRight: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  name: { fontFamily: fonts.bold, fontSize: 16 },
  sub: { fontFamily: fonts.medium, fontSize: 13, marginTop: 2 },
  tick: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  plus: { fontFamily: fonts.extrabold, fontSize: 20 },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  small: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  smallText: { fontFamily: fonts.extrabold, fontSize: 18 },
  verdict: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  verdictText: { fontFamily: fonts.extrabold, fontSize: 18 },
  badge: { fontFamily: fonts.semibold, fontSize: 13 },
  add: { height: 54, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  addText: { fontFamily: fonts.bold, fontSize: 15 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderStyle: 'dashed' },
  ideaText: { fontFamily: fonts.semibold, fontSize: 13 },
});
