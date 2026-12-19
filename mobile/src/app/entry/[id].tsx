import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useCategories, useDeleteTransaction, useTransaction, useUpdateTransaction } from '@/api/hooks';
import { Screen } from '@/components/Screen';
import { DatePickerModal } from '@/components/DatePickerModal';
import { BackHeader, Button, Chip, ErrorText, Field, Loading, Segmented, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { shortDate } from '@/lib/format';

/** Edit or delete one entry. */
export default function EditEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { data: entry, isLoading, error: loadError } = useTransaction(id);
  const { data: categories = [] } = useCategories();
  const update = useUpdateTransaction();
  const remove = useDeleteTransaction();

  const [amount, setAmount] = useState('');
  const [received, setReceived] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [kind, setKind] = useState<'NEED' | 'WANT' | null>(null);
  const [date, setDate] = useState(new Date());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!entry) return;
    setAmount(String(Math.abs(entry.amount)));
    setReceived(entry.amount < 0);
    setCategoryId(entry.categoryId);
    setNote(entry.note ?? '');
    setKind(entry.tag === 'NEED' || entry.tag === 'WANT' ? entry.tag : null);
    setDate(new Date(entry.occurredAt));
  }, [entry]);

  const save = () => {
    const n = Number(amount.replace(/,/g, ''));
    if (!Number.isFinite(n) || n <= 0) return setError('Enter an amount above zero');
    if (!entry) return;
    const old = new Date(entry.occurredAt);
    const when = new Date(date.getFullYear(), date.getMonth(), date.getDate(), old.getHours(), old.getMinutes(), old.getSeconds());
    update.mutate(
      {
        id: entry.id,
        amount: received ? -n : n,
        categoryId,
        note,
        ...(kind && !received ? { tag: kind } : entry.tag && (entry.tag === 'NEED' || entry.tag === 'WANT' || received) ? { clearTag: true } : {}),
        occurredAt: when.toISOString(),
      },
      { onSuccess: () => router.back(), onError: (e) => setError(e.message) },
    );
  };

  const del = () => {
    if (!confirmDelete) return setConfirmDelete(true);
    remove.mutate(id, { onSuccess: () => router.back(), onError: (e) => setError(e.message) });
  };

  if (isLoading) return <Screen><Loading /></Screen>;
  if (!entry) return <Screen><BackHeader label="Back" /><ErrorText>{loadError?.message ?? 'Entry not found'}</ErrorText></Screen>;

  return (
    <Screen>
      <BackHeader label="Cancel" />
      <Text style={[styles.title, { color: theme.text }]}>Edit entry</Text>

      <Segmented
        options={[{ id: 'spent', label: 'Spent' }, { id: 'received', label: 'Received' }] as const}
        value={received ? 'received' : 'spent'}
        onChange={(v) => setReceived(v === 'received')}
      />
      <Field label="Amount (₹)" value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="Optional" maxLength={500} />

      <SectionLabel>CATEGORY</SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {categories.map((c) => (
          <Chip key={c.id} label={c.name} left={<Text>{c.emoji}</Text>} selected={c.id === categoryId} onPress={() => setCategoryId(c.id)} />
        ))}
      </ScrollView>

      {!received ? (
        <>
          <SectionLabel>NEED OR WANT (OPTIONAL)</SectionLabel>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['NEED', 'WANT'] as const).map((k) => (
              <Chip key={k} label={k === 'NEED' ? 'Need' : 'Want'} selected={kind === k} onPress={() => setKind(kind === k ? null : k)} />
            ))}
          </View>
        </>
      ) : null}

      <SectionLabel>DATE</SectionLabel>
      <Pressable onPress={() => setPickerOpen(true)} style={[styles.date, { backgroundColor: theme.card }]} accessibilityRole="button">
        <Text style={[styles.dateText, { color: theme.text }]}>{shortDate(date)}</Text>
        <Text style={[styles.dateText, { color: theme.muted }]}>Change</Text>
      </Pressable>

      <ErrorText>{error}</ErrorText>
      <Button label="Save changes" onPress={save} loading={update.isPending} />
      <Button label={confirmDelete ? 'Tap again to delete' : 'Delete entry'} kind="danger" onPress={del} loading={remove.isPending} />

      <DatePickerModal visible={pickerOpen} value={date} onClose={() => setPickerOpen(false)} onPick={(d) => { setDate(d); setPickerOpen(false); }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  date: { flexDirection: 'row', justifyContent: 'space-between', borderRadius: 14, paddingHorizontal: 14, height: 48, alignItems: 'center' },
  dateText: { fontFamily: fonts.semibold, fontSize: 15 },
});
