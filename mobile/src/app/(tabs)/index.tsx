import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { useAiParse, useAiStatus, useCategories, useCreateTransaction, useInsights } from '@/api/hooks';
import { TAGS, tagLabel, type Tag } from '@/api/types';
import { Chevron } from '@/components/ui';
import { DatePickerModal } from '@/components/DatePickerModal';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { addDays, groupIndian, isoDate, money, parseIsoDate, sameDay, shortDate } from '@/lib/format';
import { quickParse } from '@/lib/quickParse';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;
type DayChoice = 'today' | 'yesterday' | 'pick';

/** Typing on the keypad: max 8 digits before the point, 2 after. */
function pressKey(current: string, key: (typeof KEYS)[number]): string {
  if (key === 'back') return current.length > 1 ? current.slice(0, -1) : '0';
  if (key === '.') return current.includes('.') ? current : current + '.';
  const [int, dec] = current.split('.');
  if (dec !== undefined) return dec.length >= 2 ? current : current + key;
  if (int.length >= 8) return current;
  return current === '0' ? key : current + key;
}

export default function HomeScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { data: categories = [] } = useCategories();
  const { data: insights } = useInsights('MONTH', isoDate(new Date()));
  const create = useCreateTransaction();

  const [amount, setAmount] = useState('0');
  const [received, setReceived] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [tag, setTag] = useState<Tag | null>(null);
  const [tagOpen, setTagOpen] = useState(false);
  const [day, setDay] = useState<DayChoice>('today');
  const [pickedDate, setPickedDate] = useState(new Date());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [note, setNote] = useState('');
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  // Type-to-add: "250 uber yesterday" fills the form; you check it and press Save.
  const [typeMode, setTypeMode] = useState(false);
  const [typeText, setTypeText] = useState('');
  const [aiFilled, setAiFilled] = useState(false);
  const aiParse = useAiParse();
  const { data: aiStatus } = useAiStatus();
  const toastOpacity = useRef(new Animated.Value(0)).current;

  // Default to the first category once they load.
  useEffect(() => {
    if (!categoryId && categories.length) {
      setCategoryId(categories[0].id);
      setTag(categories[0].defaultTag);
    }
  }, [categories, categoryId]);

  const selected = categories.find((c) => c.id === categoryId);
  const value = Number(amount);
  const date = day === 'today' ? new Date() : day === 'yesterday' ? addDays(new Date(), -1) : pickedDate;

  const pickCategory = (id: string) => {
    if (id === categoryId) return setTagOpen((o) => !o);
    const c = categories.find((x) => x.id === id);
    setCategoryId(id);
    setTag(c?.defaultTag ?? null);
    setTagOpen(true);
  };

  const showToast = (text: string, error = false) => {
    setToast({ text, error });
    toastOpacity.setValue(1);
    Animated.timing(toastOpacity, { toValue: 0, duration: 400, delay: 1800, useNativeDriver: false }).start(
      // A newer toast stops this fade early (finished = false): keep the newer one.
      ({ finished }) => finished && setToast(null),
    );
  };

  const fill = (e: { amount: number; received: boolean; categoryId: string | null; date: Date; note: string; tag?: Tag | null }, byAi: boolean) => {
    setAmount(String(Number(e.amount.toFixed(2))));
    setReceived(e.received);
    const c = categories.find((x) => x.id === e.categoryId);
    if (c) {
      setCategoryId(c.id);
      setTag(e.tag !== undefined && e.tag !== null ? e.tag : c.defaultTag);
    }
    const today = new Date();
    if (sameDay(e.date, today)) setDay('today');
    else if (sameDay(e.date, addDays(today, -1))) setDay('yesterday');
    else {
      setPickedDate(e.date);
      setDay('pick');
    }
    setNote(e.note);
    setTypeMode(false);
    setTypeText('');
    setAiFilled(byAi);
    setTagOpen(false);
  };

  const fillFromText = () => {
    const text = typeText.trim();
    if (!text || aiParse.isPending) return;
    const q = quickParse(text, categories);
    // Simple cases are read on the phone for free; the AI only helps when the phone isn't sure.
    if (q.confident || !aiStatus?.enabled) {
      if (q.amount === null) return showToast('No amount found. Try "250 lunch"', true);
      return fill({ ...q, amount: q.amount }, false);
    }
    aiParse.mutate(text, {
      onSuccess: (r) => fill({ ...r, date: parseIsoDate(r.date), note: r.note ?? '' }, true),
      onError: (err) => {
        if (q.amount !== null) fill({ ...q, amount: q.amount }, false);
        showToast(err.message, true);
      },
    });
  };

  const save = () => {
    if (!selected || value <= 0) return;
    const now = new Date();
    const when = new Date(date.getFullYear(), date.getMonth(), date.getDate(), now.getHours(), now.getMinutes(), now.getSeconds());
    const signed = received ? -value : value;
    create.mutate(
      {
        clientId: Crypto.randomUUID(),
        categoryId: selected.id,
        amount: signed,
        occurredAt: when.toISOString(),
        note: note.trim() || undefined,
        tag: received ? null : tag,
        source: aiFilled ? 'AI' : undefined,
      },
      {
        onSuccess: (r) => r.queued && showToast('No connection · saved on phone, will sync'),
        onError: (e) => showToast(`Not saved: ${e.message}`, true),
      },
    );
    // Feels instant: reset right away, the save finishes in the background.
    showToast(`Saved ${received ? '+' : ''}₹${groupIndian(value)} · ${selected.name}`);
    setAmount('0');
    setNote('');
    setAiFilled(false);
    setTagOpen(false);
    setDay('today');
  };

  const budgetLine = useMemo(() => {
    if (!insights) return ' ';
    if (insights.budget != null && insights.budgetLeft != null) {
      return insights.budgetLeft >= 0
        ? `${money(insights.budgetLeft)} left of ${money(insights.budget)}`
        : `${money(-insights.budgetLeft)} over your ${money(insights.budget)} budget`;
    }
    return `${money(insights.spent)} spent this month`;
  }, [insights]);

  const [int, dec] = amount.split('.');
  const amountText = `${received ? '+' : ''}₹${groupIndian(Number(int))}${dec !== undefined ? '.' + dec : ''}`;

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg, paddingTop: insets.top + 14 }]}>
      {/* Top line: budget + Spent / Received */}
      <View style={styles.topRow}>
        <Text style={[styles.budget, { color: insights?.budgetLeft != null && insights.budgetLeft < 0 ? theme.danger : theme.muted }]} numberOfLines={1}>
          {budgetLine}
        </Text>
        <View style={[styles.switch, { backgroundColor: theme.card }]}>
          {(['Spent', 'Received'] as const).map((label) => {
            const on = (label === 'Received') === received;
            return (
              <Pressable
                key={label}
                onPress={() => setReceived(label === 'Received')}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.switchItem, on && { backgroundColor: theme.text }]}
              >
                <Text style={[styles.switchText, { color: on ? theme.bg : theme.muted }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Amount + note */}
      <View style={styles.amountBlock}>
        <Text
          style={[styles.amount, { color: received ? theme.positive : theme.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`Amount ${amountText}`}
        >
          {amountText}
        </Text>
        <View style={styles.noteRow}>
          <TextInput
            key={typeMode ? 'type' : 'note'}
            value={typeMode ? typeText : note}
            onChangeText={typeMode ? setTypeText : setNote}
            placeholder={typeMode ? '250 uber yesterday' : '+ add a note'}
            placeholderTextColor={theme.muted}
            style={[styles.note, { color: theme.text }, typeMode && { backgroundColor: theme.card, borderRadius: 12, minWidth: 220 }]}
            accessibilityLabel={typeMode ? 'Type the expense in words' : 'Note'}
            maxLength={typeMode ? 300 : 500}
            autoFocus={typeMode}
            returnKeyType={typeMode ? 'done' : 'default'}
            onSubmitEditing={typeMode ? fillFromText : undefined}
          />
          <Pressable
            onPress={() => (typeMode && typeText.trim() ? fillFromText() : setTypeMode((m) => !m))}
            accessibilityRole="button"
            accessibilityLabel={typeMode ? (typeText.trim() ? 'Fill in from text' : 'Close typing') : 'Type it in words'}
            hitSlop={8}
            style={[styles.magic, { backgroundColor: typeMode ? theme.accent : theme.card }]}
          >
            <Text style={[styles.magicText, { color: typeMode ? theme.onAccent : theme.text }]}>
              {aiParse.isPending ? '…' : typeMode && typeText.trim() ? '↵' : '✨'}
            </Text>
          </Pressable>
        </View>
        {typeMode ? (
          <Text style={[styles.typeHint, { color: theme.muted }]}>
            {aiParse.isPending ? 'Asking AI…' : 'Type it, press enter, check, then Save'}
          </Text>
        ) : aiFilled ? (
          <Text style={[styles.typeHint, { color: theme.muted }]}>✨ Filled in by AI · check before saving</Text>
        ) : null}
      </View>

      {/* Category chips: one scrollable row */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipScroll}>
        {categories.map((c) => {
          const on = c.id === categoryId;
          return (
            <Pressable
              key={c.id}
              onPress={() => pickCategory(c.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${c.name}${on && tag && !received ? `, tagged ${tag.toLowerCase()}` : ''}`}
              style={[styles.chip, { backgroundColor: on ? theme.accent : theme.card }]}
            >
              <Text style={styles.chipEmoji}>{c.emoji}</Text>
              <Text style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>{c.name}</Text>
              {on && tag && !received ? (
                <View style={[styles.tagBadge, { borderColor: theme.onAccent }]}>
                  <Text style={[styles.tagBadgeText, { color: theme.onAccent }]}>{tag[0]}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Need / Want / Growth / Invest: only right after picking a category */}
      {tagOpen && !received ? (
        <View style={[styles.tagRow, { backgroundColor: theme.card }]}>
          {TAGS.map((t) => {
            const on = tag === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => {
                  setTag(on ? null : t.id);
                  setTagOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.tagBtn, { borderColor: on ? theme.accent : theme.line, backgroundColor: on ? theme.accent : 'transparent' }]}
              >
                <Text style={[styles.tagText, { color: on ? theme.onAccent : theme.muted }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Date */}
      <View style={styles.dates}>
        {(['today', 'yesterday', 'pick'] as const).map((d) => {
          const on = day === d;
          const label = d === 'today' ? 'Today' : d === 'yesterday' ? 'Yesterday' : day === 'pick' && !sameDay(pickedDate, new Date()) ? shortDate(pickedDate) : 'Pick date';
          return (
            <Pressable
              key={d}
              onPress={() => (d === 'pick' ? setPickerOpen(true) : setDay(d))}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.dateChip, on && { backgroundColor: theme.card }]}
            >
              <Text style={[styles.dateText, { color: on ? theme.text : theme.muted }]}>{label}</Text>
            </Pressable>
          );
        })}
        {/* Tag is always reachable here, not only right after picking a category. */}
        {!received ? (
          <Pressable
            onPress={() => setTagOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel={tag ? `Counts as ${tagLabel(tag)}. Change` : 'Choose Need, Want, Growth or Invest'}
            style={[styles.tagChip, { borderColor: tag ? theme.text : theme.line }]}
          >
            <Text style={[styles.dateText, { color: tag ? theme.text : theme.muted }]}>{tag ? tagLabel(tag) : '+ Tag'}</Text>
            <Chevron color={tag ? theme.text : theme.muted} size={12} dir={tagOpen ? 'up' : 'down'} />
          </Pressable>
        ) : null}
      </View>

      {/* Keypad + Save, pinned above the nav */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) + 86 }]}>
        <View style={styles.keys}>
          {[0, 1, 2, 3].map((row) => (
            <View key={row} style={styles.keyRow}>
              {KEYS.slice(row * 3, row * 3 + 3).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setAmount((a) => pressKey(a, k))}
                  onLongPress={k === 'back' ? () => setAmount('0') : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={k === 'back' ? 'Delete digit (hold to clear)' : k}
                  style={({ pressed }) => [styles.key, { backgroundColor: pressed ? theme.card2 : theme.card }]}
                >
                  <Text style={[styles.keyText, { color: theme.text }]}>{k === 'back' ? '⌫' : k}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
        <Pressable
          onPress={save}
          disabled={value <= 0 || !selected}
          accessibilityRole="button"
          style={[styles.save, { backgroundColor: theme.accent, opacity: value <= 0 || !selected ? 0.4 : 1 }]}
        >
          <Text style={[styles.saveText, { color: theme.onAccent }]}>Save</Text>
        </Pressable>
      </View>

      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.toast, { top: insets.top + 56, backgroundColor: toast.error ? theme.danger : theme.text, opacity: toastOpacity }]}
        >
          <Text style={[styles.toastText, { color: theme.bg }]}>{toast.text}</Text>
        </Animated.View>
      ) : null}

      <DatePickerModal
        visible={pickerOpen}
        value={pickedDate}
        onClose={() => setPickerOpen(false)}
        onPick={(d) => {
          setPickedDate(d);
          setDay(sameDay(d, new Date()) ? 'today' : sameDay(d, addDays(new Date(), -1)) ? 'yesterday' : 'pick');
          setPickerOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  budget: { flex: 1, fontFamily: fonts.semibold, fontSize: 13 },
  switch: { flexDirection: 'row', padding: 3, borderRadius: 999, gap: 2 },
  switchItem: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  switchText: { fontFamily: fonts.bold, fontSize: 12 },
  amountBlock: { alignItems: 'center', paddingTop: 22, paddingBottom: 6, gap: 4 },
  amount: { fontFamily: fonts.extrabold, fontSize: 60, letterSpacing: -2, maxWidth: '100%' },
  note: { fontFamily: fonts.medium, fontSize: 14, textAlign: 'center', minWidth: 160, paddingVertical: 6, paddingHorizontal: 10 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  magic: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  magicText: { fontSize: 14, fontFamily: fonts.bold },
  typeHint: { fontFamily: fonts.medium, fontSize: 11 },
  chipScroll: { marginHorizontal: -20, flexGrow: 0, marginTop: 8 },
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { height: 42, borderRadius: 999, paddingLeft: 12, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  chipEmoji: { fontSize: 17 },
  chipText: { fontFamily: fonts.semibold, fontSize: 14 },
  tagBadge: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tagBadgeText: { fontFamily: fonts.extrabold, fontSize: 10 },
  tagRow: { flexDirection: 'row', gap: 6, padding: 6, borderRadius: 16, marginTop: 12 },
  tagBtn: { flex: 1, height: 34, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tagText: { fontFamily: fonts.bold, fontSize: 12 },
  dates: { flexDirection: 'row', gap: 6, marginTop: 12 },
  dateChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  dateText: { fontFamily: fonts.semibold, fontSize: 13 },
  tagChip: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1.5 },
  bottom: { marginTop: 'auto', gap: 10 },
  keys: { gap: 8 },
  keyRow: { flexDirection: 'row', gap: 8 },
  key: { flex: 1, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: fonts.semibold, fontSize: 22 },
  save: { height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontFamily: fonts.extrabold, fontSize: 16 },
  toast: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  toastText: { fontFamily: fonts.bold, fontSize: 13 },
});
