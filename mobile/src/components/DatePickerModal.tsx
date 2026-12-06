import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { MONTHS_LONG, sameDay, startOfDay } from '@/lib/format';
import { Chevron } from './ui';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Simple month calendar. Future dates are disabled (you can't spend tomorrow's money yet). */
export function DatePickerModal({ visible, value, onPick, onClose }: { visible: boolean; value: Date; onPick: (d: Date) => void; onClose: () => void }) {
  const { theme } = useTheme();
  const [month, setMonth] = useState(new Date(value.getFullYear(), value.getMonth(), 1));
  const today = startOfDay(new Date());

  const firstWeekday = (month.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
  ];
  const canGoNext = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= today;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close calendar">
        <Pressable style={[styles.card, { backgroundColor: theme.card }]} onPress={() => {}}>
          <View style={styles.header}>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} accessibilityLabel="Previous month" style={styles.nav}>
              <Chevron color={theme.text} dir="left" size={20} />
            </Pressable>
            <Text style={[styles.title, { color: theme.text }]}>
              {MONTHS_LONG[month.getMonth()]} {month.getFullYear()}
            </Text>
            <Pressable
              onPress={() => canGoNext && setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              accessibilityLabel="Next month"
              style={[styles.nav, { opacity: canGoNext ? 1 : 0.3 }]}
            >
              <Chevron color={theme.text} size={20} />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {WEEKDAYS.map((d, i) => (
              <Text key={`h${i}`} style={[styles.weekday, { color: theme.muted }]}>
                {d}
              </Text>
            ))}
            {cells.map((d, i) => {
              if (!d) return <View key={`e${i}`} style={styles.cell} />;
              const future = d > today;
              const selected = sameDay(d, value);
              return (
                <Pressable
                  key={d.toISOString()}
                  disabled={future}
                  onPress={() => onPick(d)}
                  accessibilityLabel={d.toDateString()}
                  style={[styles.cell, selected && { backgroundColor: theme.accent }]}
                >
                  <Text style={[styles.day, { color: selected ? theme.onAccent : future ? theme.line : theme.text }]}>{d.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 360, borderRadius: 24, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  nav: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', fontFamily: fonts.semibold, fontSize: 12, paddingVertical: 6 },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  day: { fontFamily: fonts.semibold, fontSize: 15 },
});
