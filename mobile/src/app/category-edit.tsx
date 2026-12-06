import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useCategories, useDeleteCategory, useSaveCategory } from '@/api/hooks';
import { TAGS, type Tag } from '@/api/types';
import { Screen } from '@/components/Screen';
import { MergeSheet } from '@/components/MergeSheet';
import { BackHeader, Button, Chip, ErrorText, Field, SectionLabel } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { chartColors, fonts } from '@/theme/tokens';

const QUICK_EMOJI = ['🍕', '☕', '🐶', '💄', '🎮', '✈️', '🏋️', '🎓', '🧋', '💡', '👶', '🎵'];

/** Add a new category (no id) or edit an existing one (id param). */
export default function CategoryEditScreen() {
  const params = useLocalSearchParams<{ id?: string; name?: string; emoji?: string; tag?: string }>();
  const { theme, mode } = useTheme();
  const { data: categories = [] } = useCategories();
  const existing = categories.find((c) => c.id === params.id);
  const save = useSaveCategory();
  const remove = useDeleteCategory();

  const [emoji, setEmoji] = useState(params.emoji || '🙂');
  const [name, setName] = useState(params.name ?? '');
  const [color, setColor] = useState(chartColors.dark[2]);
  const [limit, setLimit] = useState('');
  const [tag, setTag] = useState<Tag | null>((params.tag as Tag) || null);
  const [error, setError] = useState('');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setEmoji(existing.emoji);
    setName(existing.name);
    setColor(existing.color);
    setLimit(existing.monthlyLimit != null ? String(existing.monthlyLimit) : '');
    setTag(existing.defaultTag);
  }, [existing]);

  const submit = () => {
    setError('');
    if (!name.trim()) return setError('Give it a name');
    if (!emoji.trim()) return setError('Pick an emoji');
    const l = limit.trim() === '' ? null : Number(limit);
    if (l != null && (!Number.isFinite(l) || l < 0)) return setError('Limit must be a positive number');
    save.mutate(
      {
        id: existing?.id,
        name: name.trim(),
        emoji: emoji.trim(),
        color,
        ...(l == null ? (existing ? { clearLimit: true } : {}) : { monthlyLimit: l }),
        ...(tag ? { defaultTag: tag } : existing ? { clearDefaultTag: true } : {}),
      },
      { onSuccess: () => router.back(), onError: (e) => setError(e.message) },
    );
  };

  const del = () => {
    if (!existing) return;
    if (!confirmDelete) return setConfirmDelete(true);
    remove.mutate(existing.id, {
      onSuccess: () => router.back(),
      onError: (e) => {
        setConfirmDelete(false);
        setError(e.message);
      },
    });
  };

  return (
    <Screen>
      <BackHeader label="Cancel" />
      <Text style={[styles.title, { color: theme.text }]}>{existing ? 'Edit category' : 'New category'}</Text>

      <View style={styles.top}>
        <TextInput
          value={emoji}
          onChangeText={(v) => setEmoji(Array.from(v.trim()).slice(-2).join('') || '')}
          accessibilityLabel="Emoji: type any emoji"
          style={[styles.emojiInput, { backgroundColor: theme.card, borderColor: theme.accent, color: theme.text }]}
          maxLength={8}
          selectTextOnFocus
        />
        <View style={{ flex: 1 }}>
          <Field label="Name" value={name} onChangeText={setName} maxLength={40} placeholder="e.g. Bubble tea" />
        </View>
      </View>
      <Text style={[styles.hint, { color: theme.muted }]}>Tap the emoji box and type any emoji from your keyboard, or pick one:</Text>
      <View style={styles.quick}>
        {QUICK_EMOJI.map((e) => (
          <Pressable key={e} onPress={() => setEmoji(e)} accessibilityLabel={`Use ${e}`} style={[styles.quickBtn, { backgroundColor: theme.card }]}>
            <Text style={{ fontSize: 19 }}>{e}</Text>
          </Pressable>
        ))}
      </View>

      <SectionLabel>CHART COLOUR</SectionLabel>
      <View style={styles.swatches}>
        {chartColors.dark.map((c, i) => {
          const on = c.toLowerCase() === color.toLowerCase();
          return (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`Colour ${i + 1}`}
              style={[styles.swatch, { backgroundColor: chartColors[mode][i], borderColor: on ? theme.text : 'transparent' }]}
            />
          );
        })}
      </View>

      <Field
        label="Monthly limit (optional, ₹)"
        value={limit}
        onChangeText={(v) => setLimit(v.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="No limit"
      />

      <SectionLabel>USUALLY COUNTS AS (OPTIONAL)</SectionLabel>
      <View style={styles.tags}>
        {TAGS.map((t) => (
          <Chip key={t.id} label={t.label} selected={tag === t.id} onPress={() => setTag(tag === t.id ? null : t.id)} />
        ))}
      </View>

      <ErrorText>{error}</ErrorText>
      <Button label={existing ? 'Save changes' : 'Add category'} onPress={submit} loading={save.isPending} />
      {existing ? (
        <>
          <Button label="Merge into another category…" kind="outline" onPress={() => setMergeOpen(true)} />
          <Button label={confirmDelete ? 'Tap again to delete' : 'Delete category'} kind="danger" onPress={del} loading={remove.isPending} />
          <MergeSheet source={existing} visible={mergeOpen} onClose={() => setMergeOpen(false)} onMerged={() => router.back()} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5 },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  emojiInput: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, fontSize: 28, textAlign: 'center' },
  hint: { fontFamily: fonts.medium, fontSize: 12 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickBtn: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
