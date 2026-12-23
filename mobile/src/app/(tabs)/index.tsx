import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { useAiParse, useAiStatus, useCategories, useCreateTransaction } from '@/api/hooks';
import { DatePickerModal } from '@/components/DatePickerModal';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { addDays, groupIndian, parseIsoDate, sameDay, shortDate } from '@/lib/format';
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
  const create = useCreateTransaction();

  const [amount, setAmount] = useState('0');
  const [received, setReceived] = useState(false);
  // Optional: was it a need or a want? Tap again to clear.
  const [kind, setKind] = useState<'NEED' | 'WANT' | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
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
    }
  }, [categories, categoryId]);

  const selected = categories.find((c) => c.id === categoryId);
  const value = Number(amount);
  const date = day === 'today' ? new Date() : day === 'yesterday' ? addDays(new Date(), -1) : pickedDate;

  const pickCategory = (id: string) => setCategoryId(id);

  const showToast = (text: string, error = false) => {
    setToast({ text, error });
    toastOpacity.setValue(1);
    Animated.timing(toastOpacity, { toValue: 0, duration: 400, delay: 1800, useNativeDriver: false }).start(
      // A newer toast stops this fade early (finished = false): keep the newer one.
      ({ finished }) => finished && setToast(null),
    );
  };

  const fill = (e: { amount: number; received: boolean; categoryId: string | null; date: Date; note: string }, byAi: boolean) => {
    setAmount(String(Number(e.amount.toFixed(2))));
    setReceived(e.received);
    const c = categories.find((x) => x.id === e.categoryId);
    if (c) setCategoryId(c.id);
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
        tag: received ? null : kind,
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
    setKind(null);
    setAiFilled(false);
    setDay('today');
  };

  const [int, dec] = amount.split('.');
  const amountText = `${received ? '+' : ''}₹${groupIndian(Number(int))}${dec !== undefined ? '.' + dec : ''}`;

  // Shorter phones (iPhone in Safari, small Androids): squeeze the keypad and amount so the
  // category row always has room.
  const { height } = useWindowDimensions();
  const fit = height < 700 ? { key: 40, gap: 6, amount: 44, pad: 6, note: 40 } : height < 820 ? { key: 46, gap: 7, amount: 52, pad: 12, note: 46 } : { key: 52, gap: 8, amount: 60, pad: 22, note: 56 };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Fills the screen; scrolls only on very short screens (e.g. iPhone SE in Safari) */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.screen, { paddingTop: insets.top + (height < 700 ? 6 : 14) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
      {/* Spent / Received on the left, Need / Want on the right */}
      <View style={styles.topRow}>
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
        <View style={[styles.switch, { backgroundColor: theme.card, opacity: received ? 0.35 : 1 }]}>
          {(['NEED', 'WANT'] as const).map((k) => {
            const on = !received && kind === k;
            return (
              <Pressable
                key={k}
                disabled={received}
                onPress={() => setKind(on ? null : k)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${k === 'NEED' ? 'Need' : 'Want'}${on ? ', tap to clear' : ''}`}
                style={[styles.switchItem, on && { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.switchText, { color: on ? theme.onAccent : theme.muted }]}>{k === 'NEED' ? 'Need' : 'Want'}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Amount + note */}
      <View style={[styles.amountBlock, { paddingTop: fit.pad }]}>
        <Text
          style={[styles.amount, { fontSize: fit.amount, color: received ? theme.positive : theme.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityLabel={`Amount ${amountText}`}
        >
          {amountText}
        </Text>
        <View style={styles.noteRow}>
          {typeMode ? (
            <TextInput
              value={typeText}
              onChangeText={setTypeText}
              placeholder="250 uber yesterday"
              placeholderTextColor={theme.muted}
              style={[styles.typeInput, { color: theme.text, backgroundColor: theme.card }]}
              accessibilityLabel="Type the expense in words"
              maxLength={300}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={fillFromText}
            />
          ) : null}
          <Pressable
            onPress={() => (typeMode && typeText.trim() ? fillFromText() : setTypeMode((m) => !m))}
            accessibilityRole="button"
            accessibilityLabel={typeMode ? (typeText.trim() ? 'Fill in from text' : 'Close typing') : 'Type it in words'}
            hitSlop={8}
            style={[typeMode ? styles.magic : styles.magicPill, { backgroundColor: typeMode ? theme.accent : theme.card }]}
          >
            <Text style={[styles.magicText, { color: typeMode ? theme.onAccent : theme.muted }]}>
              {aiParse.isPending ? '…' : typeMode ? (typeText.trim() ? '↵' : '×') : '✨ Type it in words'}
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
              accessibilityLabel={c.name}
              style={[styles.chip, { backgroundColor: on ? theme.accent : theme.card }]}
            >
              <Text style={styles.chipEmoji}>{c.emoji}</Text>
              <Text style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>{c.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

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
      </View>

      {/* Note: uses the free space above the keypad */}
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Add a note… (what was it for?)"
        placeholderTextColor={theme.muted}
        multiline
        maxLength={500}
        textAlignVertical="top"
        accessibilityLabel="Note"
        style={[styles.noteBox, { minHeight: fit.note, color: theme.text, backgroundColor: theme.card }]}
      />

      {/* Keypad + Save, pinned above the nav */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) + 86 }]}>
        <View style={[styles.keys, { gap: fit.gap }]}>
          {[0, 1, 2, 3].map((row) => (
            <View key={row} style={[styles.keyRow, { gap: fit.gap }]}>
              {KEYS.slice(row * 3, row * 3 + 3).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setAmount((a) => pressKey(a, k))}
                  onLongPress={k === 'back' ? () => setAmount('0') : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={k === 'back' ? 'Delete digit (hold to clear)' : k}
                  style={({ pressed }) => [styles.key, { height: fit.key, backgroundColor: pressed ? theme.card2 : theme.card }]}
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
          style={[styles.save, { height: fit.key, backgroundColor: theme.accent, opacity: value <= 0 || !selected ? 0.4 : 1 }]}
        >
          <Text style={[styles.saveText, { color: theme.onAccent }]}>Save</Text>
        </Pressable>
      </View>
      </ScrollView>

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
  screen: { flexGrow: 1, paddingHorizontal: 20 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  switch: { flexDirection: 'row', padding: 4, borderRadius: 999, gap: 2 },
  switchItem: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999 },
  switchText: { fontFamily: fonts.bold, fontSize: 12 },
  amountBlock: { alignItems: 'center', paddingTop: 22, paddingBottom: 6, gap: 4 },
  amount: { fontFamily: fonts.extrabold, fontSize: 60, letterSpacing: -2, maxWidth: '100%' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  typeInput: { fontFamily: fonts.medium, fontSize: 14, minWidth: 220, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12 },
  magicPill: { height: 30, borderRadius: 15, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  noteBox: { flex: 1, flexShrink: 1, maxHeight: 140, marginTop: 12, marginBottom: 12, borderRadius: 16, paddingHorizontal: 14, paddingTop: 12, fontFamily: fonts.medium, fontSize: 15 },
  magic: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  magicText: { fontSize: 14, fontFamily: fonts.bold },
  typeHint: { fontFamily: fonts.medium, fontSize: 11 },
  chipScroll: { marginHorizontal: -20, flexGrow: 0, flexShrink: 0, minHeight: 42, marginTop: 8 }, // never squashed
  chips: { paddingHorizontal: 20, gap: 8 },
  chip: { height: 42, borderRadius: 999, paddingLeft: 12, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  chipEmoji: { fontSize: 17 },
  chipText: { fontFamily: fonts.semibold, fontSize: 14 },
  dates: { flexDirection: 'row', gap: 6, marginTop: 10, flexShrink: 0 },
  dateChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  dateText: { fontFamily: fonts.semibold, fontSize: 13 },
  bottom: { gap: 10 },
  keys: { gap: 8 },
  keyRow: { flexDirection: 'row', gap: 8 },
  key: { flex: 1, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: fonts.semibold, fontSize: 22 },
  save: { height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontFamily: fonts.extrabold, fontSize: 16 },
  toast: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  toastText: { fontFamily: fonts.bold, fontSize: 13 },
});
