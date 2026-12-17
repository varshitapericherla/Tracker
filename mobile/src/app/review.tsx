// AI monthly review: a short, honest summary of one budget month. Saved once written,
// so opening it again is instant and free; "Write again" spends one AI request.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAiStatus, useInsights, useSavedReview, useWriteReview } from '@/api/hooks';
import { Screen, Muted } from '@/components/Screen';
import { BackHeader, Button, Card, ErrorText, Loading, SectionLabel } from '@/components/ui';
import { isoDate, money, MONTHS_LONG, parseIsoDate, shortDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

function Stat({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  const { theme } = useTheme();
  return (
    <Card style={styles.stat}>
      <Text style={[styles.statValue, { color: danger ? theme.danger : theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[styles.small, { color: theme.muted }]}>{label}</Text>
    </Card>
  );
}

export default function ReviewScreen() {
  const { theme } = useTheme();
  const { date = isoDate(new Date()) } = useLocalSearchParams<{ date?: string }>();
  const saved = useSavedReview(date);
  const write = useWriteReview();
  const { data: ai } = useAiStatus();
  const [confirmAgain, setConfirmAgain] = useState(false);
  const { data: month } = useInsights('MONTH', date);
  const top = month?.byCategory[0];
  const change = month ? month.spent - month.previousSpentSoFar : 0;

  const review = saved.data;
  const start = parseIsoDate(review?.start ?? date);
  const title = `${MONTHS_LONG[start.getMonth()]} ${start.getFullYear()}`;
  const left = ai ? Math.max(0, ai.dailyLimit - ai.usedToday) : null;

  return (
    <Screen>
      <BackHeader label="Insights" />
      <View style={{ gap: 2 }}>
        <Text style={[styles.title, { color: theme.text }]}>✨ Monthly review</Text>
        <Muted>{title}</Muted>
      </View>

      {/* The numbers, straight from your entries: no AI needed. */}
      {month ? (
        <View style={styles.stats}>
          <Stat label="Spent" value={money(month.spent)} />
          {month.budgetLeft != null ? (
            <Stat label="Budget left" value={money(month.budgetLeft)} danger={month.budgetLeft < 0} />
          ) : null}
          <Stat
            label="vs last month"
            value={month.previousSpentSoFar > 0 ? `${change > 0 ? '▲' : '▼'} ${money(Math.abs(change))}` : '–'}
            danger={month.previousSpentSoFar > 0 && change > 0}
          />
        </View>
      ) : null}
      {top ? (
        <Muted>
          Most went to {top.emoji} {top.name}: {money(top.spent)}
        </Muted>
      ) : null}

      {saved.isLoading ? <Loading /> : null}
      <ErrorText>{saved.error?.message ?? write.error?.message}</ErrorText>

      {!saved.isLoading && !review ? (
        <Card style={{ gap: 12 }}>
          <Muted>
            The AI reads this month's totals and habits (not your notes) and writes 3–4 short points and one idea for
            next month. Once written, it's saved here.
          </Muted>
          <Button label="Write my review" onPress={() => write.mutate({ date, again: false })} loading={write.isPending} />
          {left != null ? <Text style={[styles.small, { color: theme.muted }]}>Uses 1 of your {left} AI requests left today.</Text> : null}
        </Card>
      ) : null}

      {review ? (
        <>
          <Card style={{ gap: 14 }}>
            <Text style={[styles.headline, { color: theme.text }]}>{review.headline}</Text>
            <View style={{ gap: 10 }}>
              {review.points.map((p, i) => (
                <View key={i} style={[styles.point, { backgroundColor: theme.card2 }]}>
                  <Text style={[styles.body, { color: theme.text }]}>{p}</Text>
                </View>
              ))}
            </View>
          </Card>

          <SectionLabel>ONE IDEA FOR NEXT MONTH</SectionLabel>
          <Card style={{ backgroundColor: theme.accent }}>
            <Text style={[styles.body, { color: theme.onAccent, fontFamily: fonts.bold }]}>{review.suggestion}</Text>
          </Card>

          <Text style={[styles.small, { color: theme.muted, alignSelf: 'center' }]}>
            Written {shortDate(new Date(review.createdAt))} by AI from your totals · check the numbers in Insights
          </Text>
          <Button
            label={confirmAgain ? 'Tap again to rewrite (1 AI request)' : 'Write again'}
            kind="outline"
            loading={write.isPending}
            onPress={() => {
              if (!confirmAgain) return setConfirmAgain(true);
              setConfirmAgain(false);
              write.mutate({ date, again: true });
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  headline: { fontFamily: fonts.extrabold, fontSize: 19, lineHeight: 26 },
  point: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, padding: 12, gap: 2 },
  statValue: { fontFamily: fonts.extrabold, fontSize: 17 },
  body: { flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.medium, fontSize: 12 },
});
