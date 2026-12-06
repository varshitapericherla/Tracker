import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCategories, useMergeCategory } from '@/api/hooks';
import type { Category } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Button, ErrorText } from './ui';

/** Pick a category to move every entry of `source` into. `source` is removed afterwards. */
export function MergeSheet({ source, visible, onClose, onMerged }: { source: Category; visible: boolean; onClose: () => void; onMerged: () => void }) {
  const { theme } = useTheme();
  const { data: categories = [] } = useCategories();
  const merge = useMergeCategory();
  const [target, setTarget] = useState<Category | null>(null);
  const [error, setError] = useState('');

  const run = () => {
    if (!target) return;
    merge.mutate(
      { id: source.id, targetId: target.id },
      { onSuccess: () => { onClose(); onMerged(); }, onError: (e) => setError(e.message) },
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={[styles.sheet, { backgroundColor: theme.bg }]} onPress={() => {}}>
          <View style={[styles.handle, { backgroundColor: theme.line }]} />
          <Text style={[styles.title, { color: theme.text }]}>Merge {source.emoji} {source.name} into…</Text>
          <Text style={[styles.sub, { color: theme.muted }]}>All its entries move to the category you pick, then {source.name} is removed.</Text>
          <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 6 }}>
            {categories.filter((c) => c.id !== source.id).map((c) => {
              const on = target?.id === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setTarget(c)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[styles.option, { backgroundColor: on ? theme.accent : theme.card }]}
                >
                  <Text style={{ fontSize: 18 }}>{c.emoji}</Text>
                  <Text style={[styles.optionText, { color: on ? theme.onAccent : theme.text }]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <ErrorText>{error}</ErrorText>
          <Button label={target ? `Merge into ${target.name}` : 'Pick a category'} onPress={run} disabled={!target} loading={merge.isPending} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 32, gap: 12 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3 },
  title: { fontFamily: fonts.extrabold, fontSize: 20 },
  sub: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 14, paddingHorizontal: 14 },
  optionText: { fontFamily: fonts.semibold, fontSize: 15 },
});
