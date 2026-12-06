import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCategories } from '@/api/hooks';
import type { Category } from '@/api/types';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { Button, ErrorText } from './ui';

/** Bottom sheet: pick one category, then confirm. Used for merging and for moving entries. */
export function CategorySheet({
  visible,
  title,
  sub,
  excludeId,
  actionLabel,
  loading,
  error,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  sub: string;
  excludeId?: string;
  actionLabel: (c: Category) => string;
  loading?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (c: Category) => void;
}) {
  const { theme } = useTheme();
  const { data: categories = [] } = useCategories();
  const [target, setTarget] = useState<Category | null>(null);
  useEffect(() => {
    if (!visible) setTarget(null);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={[styles.sheet, { backgroundColor: theme.bg }]} onPress={() => {}}>
          <View style={[styles.handle, { backgroundColor: theme.line }]} />
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.sub, { color: theme.muted }]}>{sub}</Text>
          <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 6 }}>
            {categories.filter((c) => c.id !== excludeId).map((c) => {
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
          <Button
            label={target ? actionLabel(target) : 'Pick a category'}
            onPress={() => target && onConfirm(target)}
            disabled={!target}
            loading={loading}
          />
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
