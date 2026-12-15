import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Category } from '@/api/types';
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

const ROW_H = 51; // row height + divider

function Grip({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d="M5 8h14M5 12h14M5 16h14" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

/** Drag a row by its handle to change the order (the order of chips on Home). */
function useDragOrder(categories: Category[], onDrop: (ids: string[]) => void) {
  const [order, setOrder] = useState<string[]>(categories.map((c) => c.id));
  const [dragging, setDragging] = useState<string | null>(null);
  const dy = useRef(new Animated.Value(0)).current;
  const state = useRef({ start: 0, current: 0, order: [] as string[] });
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const serverOrder = categories.map((c) => c.id).join();
  useEffect(() => {
    if (!dragging) setOrder(serverOrder ? serverOrder.split(',') : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverOrder]);
  state.current.order = order;

  // One responder per row, kept across renders (a new one mid-drag would lose the gesture).
  const cache = useRef(new Map<string, ReturnType<typeof PanResponder.create>['panHandlers']>()).current;
  const handlers = (id: string) => {
    const hit = cache.get(id);
    if (hit) return hit;
    const made = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const i = state.current.order.indexOf(id);
        state.current.start = i;
        state.current.current = i;
        dy.setValue(0);
        setDragging(id);
      },
      onPanResponderMove: (_, g) => {
        const { start, order: cur } = state.current;
        const target = Math.max(0, Math.min(cur.length - 1, start + Math.round(g.dy / ROW_H)));
        if (target !== state.current.current) {
          const next = cur.filter((x) => x !== id);
          next.splice(target, 0, id);
          state.current.current = target;
          state.current.order = next;
          setOrder(next);
        }
        // The row follows the finger, measured from its new slot.
        dy.setValue(g.dy - (target - start) * ROW_H);
      },
      onPanResponderRelease: () => finishRef.current(),
      onPanResponderTerminate: () => finishRef.current(),
    }).panHandlers;
    cache.set(id, made);
    return made;
  };

  const finishRef = useRef(() => {});
  finishRef.current = () => {
    Animated.spring(dy, { toValue: 0, useNativeDriver: false, bounciness: 0 }).start(() => setDragging(null));
    if (state.current.start !== state.current.current) onDropRef.current(state.current.order);
  };

  return { order, dragging, dy, handlers };
}

export default function CategoriesScreen() {
  const { theme } = useTheme();
  const { data: categories = [], isLoading, error } = useCategories();
  const reorder = useReorderCategories();
  const have = new Set(categories.map((c) => c.name.toLowerCase()));

  const drag = useDragOrder(categories, (ids) => reorder.mutate(ids));
  const byId = new Map(categories.map((c) => [c.id, c]));
  const rows = drag.order.map((id) => byId.get(id)).filter((c): c is Category => !!c);

  const move = (index: number, dir: -1 | 1) => {
    const ids = rows.map((c) => c.id);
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
        <Text style={[styles.sub, { color: theme.muted }]}>Tap to edit, set a limit or merge · drag ≡ to change the order on Home</Text>
      </View>

      <ErrorText>{error?.message ?? reorder.error?.message}</ErrorText>
      {isLoading ? <Loading /> : null}

      <View style={[styles.list, { backgroundColor: theme.card }]}>
        {rows.map((c, i) => {
          const lifted = drag.dragging === c.id;
          return (
            <Animated.View
              key={c.id}
              style={[
                styles.row,
                i > 0 && { borderTopWidth: 1, borderTopColor: theme.divider },
                { backgroundColor: theme.card },
                i === 0 && { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
                i === rows.length - 1 && { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
                lifted && { transform: [{ translateY: drag.dy }], zIndex: 10, backgroundColor: theme.card2, borderRadius: 14 },
              ]}
            >
              <Pressable
                style={styles.rowMain}
                onPress={() => router.push({ pathname: '/category-edit', params: { id: c.id } })}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${c.name}`}
              >
                <Text style={styles.emoji}>{c.emoji}</Text>
                <Text style={[styles.name, { color: theme.text }]}>{c.name}</Text>
                <Text style={[styles.limit, { color: theme.muted }]}>
                  {c.type === 'LENDING' ? 'Counts lent minus paid back' : c.monthlyLimit != null ? `${money(c.monthlyLimit)} limit` : 'No limit'}
                </Text>
              </Pressable>
              <View
                {...drag.handlers(c.id)}
                accessible
                accessibilityLabel={`Reorder ${c.name}`}
                accessibilityActions={[{ name: 'increment', label: 'Move up' }, { name: 'decrement', label: 'Move down' }]}
                onAccessibilityAction={(e) => move(i, e.nativeEvent.actionName === 'increment' ? -1 : 1)}
                style={[styles.grip, { cursor: 'grab' } as object]}
              >
                <Grip color={theme.muted} />
              </View>
            </Animated.View>
          );
        })}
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
  list: { borderRadius: 20 },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 6 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, height: 50, paddingLeft: 14 },
  emoji: { fontSize: 19, width: 24, textAlign: 'center' },
  name: { flex: 1, fontFamily: fonts.semibold, fontSize: 15 },
  limit: { fontFamily: fonts.medium, fontSize: 13, marginRight: 4 },
  grip: { width: 44, height: 50, alignItems: 'center', justifyContent: 'center' },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderStyle: 'dashed' },
  suggestionText: { fontFamily: fonts.semibold, fontSize: 13 },
});
