// Small shared building blocks, all themed from tokens.
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  return <View style={[{ backgroundColor: theme.card, borderRadius: 22, padding: 16 }, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'danger';
  loading?: boolean;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  const bg = kind === 'primary' ? theme.accent : 'transparent';
  const fg = kind === 'primary' ? theme.onAccent : kind === 'danger' ? theme.danger : theme.text;
  const border = kind === 'outline' ? theme.line : kind === 'danger' ? theme.danger : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, ...input }: TextInputProps & { label: string; hint?: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.fieldLabel, { color: theme.muted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={theme.muted}
        {...input}
        style={[styles.input, { backgroundColor: theme.card, color: theme.text }, input.style]}
      />
      {hint ? <Text style={[styles.hint, { color: theme.muted }]}>{hint}</Text> : null}
    </View>
  );
}

/** onCard: use when the chip sits inside a Card, so it stays visible. */
export function Chip({ label, selected, onPress, left, onCard }: { label: string; selected?: boolean; onPress: () => void; left?: ReactNode; onCard?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={[styles.chip, { backgroundColor: selected ? theme.text : onCard ? theme.card2 : theme.card }]}
    >
      {left}
      <Text style={[styles.chipText, { color: selected ? theme.bg : theme.muted }]}>{label}</Text>
    </Pressable>
  );
}

/** Pill switch: e.g. Week / Month / Year. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: theme.card }]}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.segItem, on && { backgroundColor: theme.text }]}
          >
            <Text style={[styles.segText, { color: on ? theme.bg : theme.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ProgressBar({ fraction, color, height = 8 }: { fraction: number; color: string; height?: number }) {
  const { theme } = useTheme();
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: theme.card2, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

/** onCard: use when the circle sits inside a Card, so it stays visible. */
export function EmojiCircle({ emoji, size = 44, onCard }: { emoji: string; size?: number; onCard?: boolean }) {
  const { theme } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: onCard ? theme.card2 : theme.card, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.45 }}>{emoji}</Text>
    </View>
  );
}

const CHEVRON_PATHS = { right: 'm9 6 6 6-6 6', left: 'm15 6-6 6 6 6', up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6' } as const;

export function Chevron({ color, dir = 'right', size = 16 }: { color: string; dir?: keyof typeof CHEVRON_PATHS; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={CHEVRON_PATHS[dir]} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

/** Top bar for pushed screens: back link + optional right action. */
export function BackHeader({ label, right }: { label: string; right?: ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={styles.backRow}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="link" style={styles.back} hitSlop={8}>
        <Chevron color={theme.muted} dir="left" size={20} />
        <Text style={[styles.backText, { color: theme.muted }]}>{label}</Text>
      </Pressable>
      {right}
    </View>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  return <Text style={[styles.section, { color: theme.muted }]}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  if (!children) return null;
  return <Text style={[styles.error, { color: theme.danger }]}>{children}</Text>;
}

/** Shown when a request is slow: the free server sleeps and needs about a minute to wake. */
export function SlowHint({ active }: { active: boolean }) {
  const { theme } = useTheme();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [active]);
  if (!slow) return null;
  return (
    <Text style={[styles.hint, { color: theme.muted, textAlign: 'center' }]}>
      Waking up the server… the first time after a break can take up to a minute.
    </Text>
  );
}

export function Loading() {
  const { theme } = useTheme();
  return (
    <View style={{ paddingVertical: 40, alignItems: 'center' }}>
      <ActivityIndicator color={theme.muted} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: { height: 52, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { fontFamily: fonts.extrabold, fontSize: 16 },
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 12 },
  input: { height: 48, borderRadius: 14, paddingHorizontal: 14, fontFamily: fonts.semibold, fontSize: 15 },
  hint: { fontFamily: fonts.medium, fontSize: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999 },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 999, gap: 4 },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  segText: { fontFamily: fonts.bold, fontSize: 13 },
  backRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44 },
  backText: { fontFamily: fonts.semibold, fontSize: 15 },
  section: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.8, marginTop: 6, marginLeft: 4 },
  error: { fontFamily: fonts.semibold, fontSize: 13 },
});
