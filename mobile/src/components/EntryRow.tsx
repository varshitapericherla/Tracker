import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Category, Transaction } from '@/api/types';
import { tagLabel } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { entryAmount, time } from '@/lib/format';
import { EmojiCircle } from './ui';

/** One entry in a list. Tap to edit. In select mode, tap toggles the tick; long-press starts select mode. */
export function EntryRow({
  t,
  category,
  showEmoji = true,
  selecting,
  selected,
  onToggle,
  onLongPress,
  pending,
}: {
  t: Transaction;
  category?: Category;
  showEmoji?: boolean;
  selecting?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  onLongPress?: () => void;
  /** Saved on this phone, not on the server yet. */
  pending?: boolean;
}) {
  const { theme } = useTheme();
  const when = new Date(t.occurredAt);
  const title = t.note || category?.name || 'Entry';
  const sub = [category && t.note ? category.name : null, time(when), tagLabel(t.tag) || null].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => {
        if (selecting) onToggle?.();
        else if (!pending) router.push({ pathname: '/entry/[id]', params: { id: t.id } });
      }}
      onLongPress={pending ? undefined : onLongPress}
      delayLongPress={350}
      accessibilityRole={selecting ? 'checkbox' : 'button'}
      accessibilityState={selecting ? { checked: !!selected } : undefined}
      accessibilityLabel={`${title}, ${entryAmount(t.amount)}, ${sub}${selecting ? '' : pending ? '. Waiting to sync' : '. Edit'}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      {selecting ? (
        <View
          style={[
            styles.tick,
            selected ? { backgroundColor: theme.accent, borderColor: theme.accent } : { borderColor: theme.line },
          ]}
        >
          {selected ? <Text style={[styles.tickMark, { color: theme.onAccent }]}>✓</Text> : null}
        </View>
      ) : showEmoji ? (
        <EmojiCircle emoji={category?.emoji ?? '•'} />
      ) : null}
      <View style={styles.middle}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.subRow}>
          <Text style={[styles.sub, { color: theme.muted }]} numberOfLines={1}>
            {sub}
          </Text>
          {pending ? (
            <Text style={[styles.badge, { backgroundColor: theme.card2, color: theme.muted }]}>WAITING TO SYNC</Text>
          ) : null}
          {t.source === 'IMPORT' ? (
            <Text style={[styles.badge, { backgroundColor: theme.card2, color: theme.muted }]}>CSV</Text>
          ) : null}
        </View>
      </View>
      <Text style={[styles.amount, { color: t.amount < 0 ? theme.positive : theme.text }]}>{entryAmount(t.amount)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  middle: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: fonts.bold, fontSize: 15 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sub: { fontFamily: fonts.medium, fontSize: 12, flexShrink: 1 },
  badge: { fontFamily: fonts.bold, fontSize: 10, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  tick: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 2 },
  tickMark: { fontFamily: fonts.extrabold, fontSize: 18 },
  amount: { fontFamily: fonts.bold, fontSize: 15, minWidth: 64, textAlign: 'right' },
});
