import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

/** Shared frame for the login and sign-up screens. */
export function AuthForm({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} accessibilityLabel="Daywise clover logo" />
          <Text style={[styles.brandName, { color: theme.text }]}>Daywise</Text>
        </View>
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text>
        <View style={styles.form}>{children}</View>
        <View style={styles.footer}>{footer}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 24, flexGrow: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28 },
  logo: { width: 56, height: 56, borderRadius: 16 },
  brandName: { fontFamily: fonts.extrabold, fontSize: 22, letterSpacing: -0.3 },
  title: { fontFamily: fonts.extrabold, fontSize: 30, letterSpacing: -0.6 },
  subtitle: { fontFamily: fonts.medium, fontSize: 15, marginTop: 6, lineHeight: 21 },
  form: { marginTop: 32, gap: 16 },
  footer: { marginTop: 24, alignItems: 'center' },
});
