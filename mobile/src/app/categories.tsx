import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useCategories, useReorderCategories } from '@/api/hooks';
import { Screen } from '@/components/Screen';
import { BackHeader, ErrorText, Loading, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { money } from '@/lib/format';
import Svg, { Path } from 'react-native-svg';

/** Ready-made categories people often want. One tap opens the form pre-filled. */
export const SUGGESTIONS = [
  { emoji: '🎁', name: 'Gifts' },
  { emoji: '👨‍👩‍👧', name: 'Family' },
  { emoji: '📚', name: 'Learning', tag: 'GROWTH' },
  { emoji: '🔁', name: 'Subscriptions', tag: 'WANT' },
  { emoji: '🤝', name: 'Owe me' },
] as const;

function Arrow({ up, color }: { up?: boolean; color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d={up ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export default function CategoriesScreen() {
  const { theme } = useTheme();
  const { data: categories = [], isLoading, error } = useCategories();
  const reorder = useReorderCategories();
  const have = new Set(categories.map((c) => c.name.toLowerCase()));

  const move = (index: number, dir: -1 | 1) => {
    const ids = categories.map((c) => c.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    reorder.mutate(ids);
  };

  return (
    <Screen>
      <BackHeader
        label="Settings"
        right={
          <Pressable
            onPress={() => router.push('/category-edit')}
            accessibilityRole="button"
            accessibilityLabel="New category"
            style={[styles.plus, { backgroundColor: theme.accent }]}
          >
            <Text style={[styles.plusText, { color: theme.onAccent }]}>+</Text>
          </Pressable>
        }
      />
      <View style={{ gap: 4 }}>
        <Text style={[styles.title, { color: theme.text }]}>Categories</Text>
        <Text style={[styles.sub, { color: theme.muted }]}>Tap to edit, set a limit or merge · arrows change the order on Home</Text>
      </View>

      <ErrorText>{error?.message ?? reorder.error?.message}</ErrorText>
      {isLoading ? <Loading /> : null}

      <View style={[styles.list, { backgroundColor: theme.card }]}>
        {categories.map((c, i) => (
          <View key={c.id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: theme.divider }]}>
            <Pressable
              style={styles.rowMain}
              onPress={() => router.push({ pathname: '/category-edit', params: { id: c.id } })}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${c.name}`}
            >
              <Text style={styles.emoji}>{c.emoji}</Text>
              <Text style={[styles.name, { color: theme.text }]}>{c.name}</Text>
              <Text style={[styles.limit, { color: theme.muted }]}>
                {c.type === 'LENDING' ? 'Not spending' : c.monthlyLimit != null ? `${money(c.monthlyLimit)} limit` : 'No limit'}
              </Text>
            </Pressable>
            <Pressable onPress={() => move(i, -1)} disabled={i === 0} accessibilityLabel={`Move ${c.name} up`} style={[styles.arrow, { opacity: i === 0 ? 0.25 : 1 }]}>
              <Arrow up color={theme.muted} />
            </Pressable>
            <Pressable onPress={() => move(i, 1)} disabled={i === categories.length - 1} accessibilityLabel={`Move ${c.name} down`} style={[styles.arrow, { opacity: i === categories.length - 1 ? 0.25 : 1 }]}>
              <Arrow color={theme.muted} />
            </Pressable>
          </View>
        ))}
      </View>

      <SectionLabel>SUGGESTIONS</SectionLabel>
      <View style={styles.suggestions}>
        {SUGGESTIONS.filter((s) => !have.has(s.name.toLowerCase())).map((s) => (
          <Pressable
            key={s.name}
            onPress={() => router.push({ pathname: '/category-edit', params: { name: s.name, emoji: s.emoji, tag: 'tag' in s ? s.tag : '' } })}
            accessibilityRole="button"
            accessibilityLabel={`Add ${s.name}`}
            style={[styles.suggestion, { borderColor: theme.line }]}
          >
            <Text style={{ fontSize: 15 }}>{s.emoji}</Text>
            <Text style={[styles.suggestionText, { color: theme.muted }]}>{s.name}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  plusText: { fontFamily: fonts.bold, fontSize: 24, marginTop: -2 },
  title: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  sub: { fontFamily: fonts.medium, fontSize: 13 },
  list: { borderRadius: 20, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, height: 50, paddingLeft: 14 },
  emoji: { fontSize: 19, width: 24, textAlign: 'center' },
  name: { flex: 1, fontFamily: fonts.semibold, fontSize: 15 },
  limit: { fontFamily: fonts.medium, fontSize: 13, marginRight: 4 },
  arrow: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderStyle: 'dashed' },
  suggestionText: { fontFamily: fonts.semibold, fontSize: 13 },
});
