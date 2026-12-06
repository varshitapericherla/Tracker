// AI monthly review: a short, honest summary of one budget month. Saved once written,
// so opening it again is instant and free; "Write again" spends one AI request.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAiStatus, useSavedReview, useWriteReview } from '@/api/hooks';
import { Screen, Muted } from '@/components/Screen';
import { BackHeader, Button, Card, ErrorText, Loading, SectionLabel } from '@/components/ui';
import { isoDate, MONTHS_LONG, parseIsoDate, shortDate } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

export default function ReviewScreen() {
  const { theme } = useTheme();
  const { date = isoDate(new Date()) } = useLocalSearchParams<{ date?: string }>();
  const saved = useSavedReview(date);
  const write = useWriteReview();
  const { data: ai } = useAiStatus();
  const [confirmAgain, setConfirmAgain] = useState(false);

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

      {saved.isLoading ? <Loading /> : null}
      <ErrorText>{saved.error?.message ?? write.error?.message}</ErrorText>

      {!saved.isLoading && !review ? (
        <Card style={{ gap: 12 }}>
          <Muted>
            The AI reads this month's totals (not your notes) and writes where the money went, how Need / Want / Growth /
            Invest looks, any limits crossed, and one idea for next month.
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
                <View key={i} style={styles.point}>
                  <View style={[styles.dot, { backgroundColor: theme.accent }]} />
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
  point: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 8 },
  body: { flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.medium, fontSize: 12 },
});
