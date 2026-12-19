// Picking a time without typing: hour and minutes with − / +, and AM / PM.
// Values are "HH:mm" in 24-hour time (what the server stores).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

const pad = (n: number) => String(n).padStart(2, '0');

function split(value: string) {
  const h24 = Number(value.slice(0, 2)) || 0;
  const m = Number(value.slice(3, 5)) || 0;
  return { h12: h24 % 12 === 0 ? 12 : h24 % 12, m, pm: h24 >= 12 };
}

function join(h12: number, m: number, pm: boolean) {
  const h24 = (h12 % 12) + (pm ? 12 : 0);
  return `${pad(h24)}:${pad(m)}`;
}

/** "21:30" → "9:30 pm" */
export function timeLabel(t: string) {
  const { h12, m, pm } = split(t);
  return `${h12}${m === 0 ? '' : ':' + pad(m)} ${pm ? 'pm' : 'am'}`;
}

function Spin({ value, onMinus, onPlus, label }: { value: string; onMinus: () => void; onPlus: () => void; label: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.spin}>
      <Pressable onPress={onMinus} hitSlop={6} accessibilityLabel={`Earlier ${label}`} style={[styles.btn, { backgroundColor: theme.card }]}>
        <Text style={[styles.sign, { color: theme.text }]}>−</Text>
      </Pressable>
      <Text style={[styles.value, { color: theme.text }]} accessibilityLabel={`${label} ${value}`}>
        {value}
      </Text>
      <Pressable onPress={onPlus} hitSlop={6} accessibilityLabel={`Later ${label}`} style={[styles.btn, { backgroundColor: theme.card }]}>
        <Text style={[styles.sign, { color: theme.text }]}>+</Text>
      </Pressable>
    </View>
  );
}

export function TimePicker({ value, onChange, minuteStep = 5 }: { value: string; onChange: (v: string) => void; minuteStep?: number }) {
  const { theme } = useTheme();
  const { h12, m, pm } = split(value);
  const setH = (h: number) => onChange(join(((h + 11) % 12) + 1, m, pm));
  const setM = (mm: number) => onChange(join(h12, (mm + 60) % 60, pm));
  return (
    <View style={[styles.wrap, { backgroundColor: theme.card2 }]}>
      <Spin label="hour" value={String(h12)} onMinus={() => setH(h12 - 1)} onPlus={() => setH(h12 + 1)} />
      <Text style={[styles.colon, { color: theme.muted }]}>:</Text>
      <Spin
        label="minutes"
        value={pad(m)}
        onMinus={() => setM(Math.ceil(m / minuteStep) * minuteStep - minuteStep)}
        onPlus={() => setM(Math.floor(m / minuteStep) * minuteStep + minuteStep)}
      />
      <View style={[styles.ampm, { backgroundColor: theme.card }]}>
        {(['am', 'pm'] as const).map((k) => {
          const on = (k === 'pm') === pm;
          return (
            <Pressable
              key={k}
              onPress={() => onChange(join(h12, m, k === 'pm'))}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.ampmItem, on && { backgroundColor: theme.text }]}
            >
              <Text style={[styles.ampmText, { color: on ? theme.bg : theme.muted }]}>{k.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, padding: 8, gap: 4 },
  spin: { alignItems: 'center', gap: 2 },
  btn: { width: 34, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sign: { fontFamily: fonts.extrabold, fontSize: 18 },
  value: { fontFamily: fonts.extrabold, fontSize: 22, minWidth: 36, textAlign: 'center' },
  colon: { fontFamily: fonts.extrabold, fontSize: 22 },
  ampm: { flexDirection: 'column', padding: 3, borderRadius: 12, gap: 3 },
  ampmItem: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9, alignItems: 'center' },
  ampmText: { fontFamily: fonts.bold, fontSize: 13 },
});
