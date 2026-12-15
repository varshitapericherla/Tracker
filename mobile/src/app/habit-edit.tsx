import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useCategories, useDeleteHabit, useHabits, useSaveHabit } from '@/api/hooks';
import type { HabitInput, HabitKind, HabitSchedule, MoneyRule } from '@/api/types';
import { Screen } from '@/components/Screen';
import { BackHeader, Button, Chip, ErrorText, Field, SectionLabel, Segmented } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { HABIT_COLOR, normalizeTime, slots, STARTERS } from '@/lib/habits';
import { askReminderPermission, remindersSupported } from '@/lib/reminders';

const QUICK_EMOJI = ['💪', '🏃', '📚', '💧', '🧘', '🍎', '😴', '🦷', '💊', '🧹', '✍️', '🚭'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const KINDS = [
  { id: 'CHECK', label: 'Tick' },
  { id: 'COUNT', label: 'Count' },
  { id: 'MONEY', label: 'Money' },
] as const;

const SCHEDULES: { id: HabitSchedule; label: string }[] = [
  { id: 'DAILY', label: 'Every day' },
  { id: 'WEEKDAYS', label: 'Some weekdays' },
  { id: 'TIMES_PER_WEEK', label: 'X a week' },
  { id: 'MONTH_DAYS', label: 'Monthly dates' },
  { id: 'TIMES_PER_MONTH', label: 'X a month' },
  { id: 'HOURLY', label: 'Hourly' },
];

const RULES: { id: MoneyRule; label: string; hint: string }[] = [
  { id: 'NO_SPEND', label: 'No-spend day', hint: 'Done when you spend nothing that day.' },
  { id: 'UNDER_DAILY_BUDGET', label: 'Under daily budget', hint: 'Done when the day stays under your monthly budget ÷ days in the month.' },
  { id: 'NO_CATEGORY', label: 'Avoid a category', hint: 'Done when nothing is spent on the chosen category that day.' },
  { id: 'UNDER_AMOUNT', label: 'Spend under ₹…', hint: 'Done when the day stays under your amount (for one category, or in total).' },
];

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.stepper}>
      <Text style={[styles.stepLabel, { color: theme.text }]}>{label}</Text>
      <View style={styles.stepBtns}>
        <Pressable onPress={() => onChange(Math.max(min, value - 1))} accessibilityLabel={`Less, ${label}`} style={[styles.stepBtn, { backgroundColor: theme.card }]}>
          <Text style={[styles.stepSign, { color: theme.text }]}>−</Text>
        </Pressable>
        <Text style={[styles.stepValue, { color: theme.text }]}>{value}</Text>
        <Pressable onPress={() => onChange(Math.min(max, value + 1))} accessibilityLabel={`More, ${label}`} style={[styles.stepBtn, { backgroundColor: theme.card }]}>
          <Text style={[styles.stepSign, { color: theme.text }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Toggle({ label, on, onPress, a11y, wide }: { label: string; on: boolean; onPress: () => void; a11y: string; wide?: boolean }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={a11y}
      style={[wide ? styles.dateCell : styles.dayCell, { backgroundColor: on ? theme.text : theme.card }]}
    >
      <Text style={[styles.cellText, { color: on ? theme.bg : theme.muted }]}>{label}</Text>
    </Pressable>
  );
}

/** Add a habit (optionally from a starter idea) or edit one (id param). */
export default function HabitEditScreen() {
  const params = useLocalSearchParams<{ id?: string; preset?: string }>();
  const { theme } = useTheme();
  const { data: habits = [] } = useHabits();
  const { data: categories = [] } = useCategories();
  const existing = habits.find((h) => h.id === params.id);
  const start: HabitInput = useMemo(
    () =>
      (existing && {
        ...existing,
        everyHours: existing.everyHours ?? undefined,
        windowFrom: existing.windowFrom ?? undefined,
        windowUntil: existing.windowUntil ?? undefined,
        moneyRule: existing.moneyRule ?? undefined,
      }) ??
      STARTERS.find((s) => s.key === params.preset)?.input ?? {
        name: '',
        emoji: '💪',
        color: HABIT_COLOR,
        kind: 'CHECK',
        schedule: 'DAILY',
        reminders: [],
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [existing?.id, params.preset],
  );
  const save = useSaveHabit();
  const remove = useDeleteHabit();

  const [emoji, setEmoji] = useState(start.emoji);
  const [name, setName] = useState(start.name);
  const [kind, setKind] = useState<HabitKind>(start.kind);
  const [target, setTarget] = useState(start.target ?? 8);
  const [schedule, setSchedule] = useState<HabitSchedule>(start.schedule);
  const [weekdays, setWeekdays] = useState(start.weekdaysMask && start.weekdaysMask !== 127 ? start.weekdaysMask : 0b0011111);
  const [monthDays, setMonthDays] = useState(start.monthDaysMask || 1);
  const [times, setTimes] = useState(start.timesPerPeriod ?? 3);
  const [everyHours, setEveryHours] = useState(start.everyHours ?? 2);
  const [from, setFrom] = useState(start.windowFrom ?? '08:00');
  const [until, setUntil] = useState(start.windowUntil ?? '22:00');
  const [rule, setRule] = useState<MoneyRule>(start.moneyRule ?? 'NO_SPEND');
  const [categoryId, setCategoryId] = useState<string | null>(start.categoryId ?? null);
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : '');
  const [reminders, setReminders] = useState<string[]>(start.reminders ?? []);
  const [newTime, setNewTime] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const effectiveKind: HabitKind = schedule === 'HOURLY' ? 'COUNT' : kind;
  const fromOk = normalizeTime(from);
  const untilOk = normalizeTime(until);
  const hourSlots = fromOk && untilOk ? slots(fromOk, untilOk, everyHours) : [];
  const schedules = kind === 'MONEY' ? SCHEDULES.filter((s) => s.id !== 'HOURLY') : SCHEDULES;
  const ruleInfo = RULES.find((r) => r.id === rule)!;

  const addTime = () => {
    const t = normalizeTime(newTime);
    if (!t) return setError('Write the time like 07:30 or 21:00');
    setError('');
    setReminders((r) => Array.from(new Set([...r, t])).sort());
    setNewTime('');
  };

  const submit = async () => {
    setError('');
    if (!name.trim()) return setError('Give the habit a name');
    if (schedule === 'HOURLY' && (!fromOk || !untilOk)) return setError('Write the hours like 08:00 and 22:00');
    const input: HabitInput = {
      name: name.trim(),
      emoji: emoji || '✅',
      color: start.color || HABIT_COLOR,
      kind: effectiveKind,
      target: effectiveKind === 'COUNT' ? target : 1,
      schedule,
      weekdaysMask: weekdays,
      monthDaysMask: monthDays,
      timesPerPeriod: times,
      everyHours,
      windowFrom: fromOk ?? undefined,
      windowUntil: untilOk ?? undefined,
      moneyRule: kind === 'MONEY' ? rule : undefined,
      categoryId: kind === 'MONEY' && (rule === 'NO_CATEGORY' || rule === 'UNDER_AMOUNT') ? categoryId : null,
      amount: kind === 'MONEY' && rule === 'UNDER_AMOUNT' ? Number(amount) || null : null,
      reminders,
    };
    if (reminders.length > 0 && remindersSupported) {
      const ok = await askReminderPermission();
      if (!ok) setNote('Notifications are off for Tracker, so reminders won’t ring. Turn them on in your phone’s settings.');
    }
    save.mutate(
      { id: existing?.id, input },
      { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/habits')), onError: (e) => setError(e.message) },
    );
  };

  const del = () => {
    if (!existing) return;
    if (!confirmDelete) return setConfirmDelete(true);
    remove.mutate(existing.id, {
      onSuccess: () => router.dismissTo('/habits'),
      onError: (e) => {
        setConfirmDelete(false);
        setError(e.message);
      },
    });
  };

  return (
    <Screen>
      <BackHeader label="Cancel" />
      <Text style={[styles.title, { color: theme.text }]}>{existing ? 'Edit habit' : 'New habit'}</Text>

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
          <Field label="Name" value={name} onChangeText={setName} maxLength={40} placeholder="e.g. Morning walk" />
        </View>
      </View>
      <View style={styles.quick}>
        {QUICK_EMOJI.map((e) => (
          <Pressable key={e} onPress={() => setEmoji(e)} accessibilityLabel={`Use ${e}`} style={[styles.quickBtn, { backgroundColor: theme.card }]}>
            <Text style={{ fontSize: 19 }}>{e}</Text>
          </Pressable>
        ))}
      </View>

      <SectionLabel>TYPE</SectionLabel>
      <Segmented
        options={KINDS}
        value={effectiveKind}
        onChange={(k) => {
          setKind(k);
          if (k === 'MONEY' && schedule === 'HOURLY') setSchedule('DAILY');
          if (k !== 'COUNT' && schedule === 'HOURLY') setSchedule('DAILY');
        }}
      />
      <Text style={[styles.hint, { color: theme.muted }]}>
        {effectiveKind === 'CHECK'
          ? 'One tap to tick it off.'
          : effectiveKind === 'COUNT'
            ? 'Tap + each time, up to a goal (glasses of water, pages…).'
            : 'Ticks itself from your entries. Nothing to tap.'}
      </Text>

      {effectiveKind === 'COUNT' && schedule !== 'HOURLY' ? (
        <Stepper label="Goal per day" value={target} min={1} max={100} onChange={setTarget} />
      ) : null}

      {kind === 'MONEY' ? (
        <>
          <SectionLabel>CHECKS</SectionLabel>
          <View style={styles.chips}>
            {RULES.map((r) => (
              <Chip key={r.id} label={r.label} selected={rule === r.id} onPress={() => setRule(r.id)} />
            ))}
          </View>
          <Text style={[styles.hint, { color: theme.muted }]}>{ruleInfo.hint}</Text>
          {rule === 'NO_CATEGORY' || rule === 'UNDER_AMOUNT' ? (
            <View style={styles.chips}>
              {rule === 'UNDER_AMOUNT' ? <Chip label="All spending" selected={categoryId == null} onPress={() => setCategoryId(null)} /> : null}
              {categories.map((c) => (
                <Chip key={c.id} label={`${c.emoji} ${c.name}`} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
              ))}
            </View>
          ) : null}
          {rule === 'UNDER_AMOUNT' ? (
            <Field label="Stay under (₹ per day)" value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder="e.g. 300" />
          ) : null}
        </>
      ) : null}

      <SectionLabel>WHEN</SectionLabel>
      <View style={styles.chips}>
        {schedules.map((s) => (
          <Chip
            key={s.id}
            label={s.label}
            selected={schedule === s.id}
            onPress={() => {
              setSchedule(s.id);
              if (s.id === 'HOURLY' && reminders.length === 0 && hourSlots.length > 0) setReminders(hourSlots);
            }}
          />
        ))}
      </View>

      {schedule === 'WEEKDAYS' ? (
        <View style={styles.days}>
          {WEEKDAYS.map((d, i) => (
            <Toggle key={i} label={d} a11y={WEEKDAY_NAMES[i]} on={!!(weekdays & (1 << i))} onPress={() => setWeekdays(weekdays ^ (1 << i))} />
          ))}
        </View>
      ) : null}
      {schedule === 'TIMES_PER_WEEK' ? <Stepper label="Times a week" value={times} min={1} max={7} onChange={setTimes} /> : null}
      {schedule === 'TIMES_PER_MONTH' ? <Stepper label="Times a month" value={times} min={1} max={31} onChange={setTimes} /> : null}
      {schedule === 'MONTH_DAYS' ? (
        <>
          <View style={styles.dates}>
            {Array.from({ length: 31 }, (_, i) => (
              <Toggle key={i} wide label={String(i + 1)} a11y={`Day ${i + 1}`} on={!!(monthDays & (1 << i))} onPress={() => setMonthDays(monthDays ^ (1 << i))} />
            ))}
          </View>
          <Text style={[styles.hint, { color: theme.muted }]}>29th–31st fall on the last day in shorter months.</Text>
        </>
      ) : null}
      {schedule === 'HOURLY' ? (
        <>
          <Stepper label="Every how many hours" value={everyHours} min={1} max={12} onChange={setEveryHours} />
          <View style={styles.two}>
            <View style={{ flex: 1 }}>
              <Field label="From" value={from} onChangeText={setFrom} onBlur={() => fromOk && setFrom(fromOk)} placeholder="08:00" keyboardType="numbers-and-punctuation" />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Until" value={until} onChangeText={setUntil} onBlur={() => untilOk && setUntil(untilOk)} placeholder="22:00" keyboardType="numbers-and-punctuation" />
            </View>
          </View>
          <Text style={[styles.hint, { color: theme.muted }]}>
            {hourSlots.length > 0 ? `${hourSlots.length} times a day: ${hourSlots.join(', ')}` : 'Write the hours like 08:00 and 22:00.'}
          </Text>
        </>
      ) : null}

      <SectionLabel>REMINDERS</SectionLabel>
      <View style={styles.chips}>
        {reminders.map((t) => (
          <Chip key={t} label={`${t}  ×`} onPress={() => setReminders(reminders.filter((r) => r !== t))} />
        ))}
        {reminders.length === 0 ? <Text style={[styles.hint, { color: theme.muted }]}>No reminders yet.</Text> : null}
      </View>
      <View style={styles.two}>
        <View style={{ flex: 1 }}>
          <Field
            label="Remind me at"
            value={newTime}
            onChangeText={setNewTime}
            onSubmitEditing={addTime}
            placeholder="e.g. 07:30"
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
          />
        </View>
        <Pressable onPress={addTime} accessibilityRole="button" style={[styles.addTime, { backgroundColor: theme.card }]}>
          <Text style={[styles.addTimeText, { color: theme.text }]}>Add</Text>
        </Pressable>
      </View>
      {schedule === 'HOURLY' && hourSlots.length > 0 ? (
        <Chip label="Remind me at every slot" onPress={() => setReminders(hourSlots)} />
      ) : null}
      <Text style={[styles.hint, { color: theme.muted }]}>
        {remindersSupported
          ? 'Add as many times as you like. They ring on the habit’s days, even offline.'
          : 'Reminders ring in the Android app. This web version can’t send them yet.'}
      </Text>

      <ErrorText>{error}</ErrorText>
      {note ? <Text style={[styles.hint, { color: theme.muted }]}>{note}</Text> : null}
      <Button label={existing ? 'Save changes' : 'Add habit'} onPress={submit} loading={save.isPending} />
      {existing ? (
        <Button
          label={confirmDelete ? 'Tap again to delete it and its history' : 'Delete habit'}
          kind="danger"
          onPress={del}
          loading={remove.isPending}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.4 },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  emojiInput: { width: 64, height: 64, borderRadius: 20, borderWidth: 2, fontSize: 30, textAlign: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hint: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCell: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  dates: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dateCell: { width: 40, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontFamily: fonts.bold, fontSize: 13 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  stepBtns: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontFamily: fonts.extrabold, fontSize: 20 },
  stepValue: { fontFamily: fonts.extrabold, fontSize: 18, minWidth: 28, textAlign: 'center' },
  two: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  addTime: { height: 48, borderRadius: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  addTimeText: { fontFamily: fonts.bold, fontSize: 15 },
});
