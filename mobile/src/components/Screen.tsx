import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

/** Standard screen: themed background, big title, room for the floating nav. */
export function Screen({ title, children }: { title?: string; children?: ReactNode }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 110 }]}
    >
      {title ? <Text style={[styles.title, { color: theme.text }]}>{title}</Text> : null}
      <View style={styles.body}>{children}</View>
    </ScrollView>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  return <Text style={[styles.muted, { color: theme.muted }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20 },
  title: { fontFamily: fonts.extrabold, fontSize: 28, letterSpacing: -0.5 },
  body: { marginTop: 14, gap: 12 },
  muted: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
});
