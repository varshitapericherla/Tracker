import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useCategories, useDeleteHabit, useHabits, useSaveHabit } from '@/api/hooks';
import type { HabitInput, HabitKind, HabitSchedule, MoneyRule } from '@/api/types';
import { Screen } from '@/components/Screen';
import { BackHeader, Button, Chevron, Chip, ErrorText, Field } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { HABIT_COLOR, normalizeTime, slots, STARTERS } from '@/lib/habits';
import { askReminderPermission, remindersSupported } from '@/lib/reminders';

const QUICK_EMOJI = ['💪', '🏃', '📚', '🧘', '🍎', '😴', '🧹'];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const QUICK_TIMES = [
  { t: '07:00', label: '7 am' },
  { t: '09:00', label: '9 am' },
  { t: '13:00', label: '1 pm' },
  { t: '18:00', label: '6 pm' },
  { t: '21:00', label: '9 pm' },
];

const KINDS: { id: HabitKind; icon: string; title: string; example: string }[] = [
  { id: 'CHECK', icon: '✓', title: 'Do it', example: 'Gym, walk' },
  { id: 'COUNT', icon: '🔢', title: 'Count it', example: '8 glasses' },
];
// Money habits are no longer offered for new habits; old ones can still be edited.
const MONEY_KIND = { id: 'MONEY' as HabitKind, icon: '₹', title: 'Money', example: 'From entries' };

const SCHEDULES: { id: HabitSchedule; label: string }[] = [
  { id: 'DAILY', label: 'Every day' },
  { id: 'EVERY_N_DAYS', label: 'Every other day / every few days' },
  { id: 'WEEKDAYS', label: 'On certain days' },
  { id: 'TIMES_PER_WEEK', label: 'A few times a week' },
  { id: 'MONTH_DAYS', label: 'On dates each month' },
  { id: 'TIMES_PER_MONTH', label: 'A few times a month' },
  { id: 'HOURLY', label: 'Every few hours' },
];

const RULES: { id: MoneyRule; label: string; hint: string }[] = [
  { id: 'NO_SPEND', label: 'Spend nothing', hint: 'Done on days you spend nothing.' },
  { id: 'UNDER_DAILY_BUDGET', label: 'Stay under my daily budget', hint: 'Your monthly budget ÷ days in the month.' },
  { id: 'NO_CATEGORY', label: 'Don’t spend on…', hint: 'Pick the category to avoid.' },
  { id: 'UNDER_AMOUNT', label: 'Spend less than ₹…', hint: 'In total or on one category.' },
];

const ordinal = (d: number) => d + (d % 100 >= 11 && d % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][d % 10] ?? 'th');
const timeLabel = (t: string) => {
  const h = Number(t.slice(0, 2));
  const m = t.slice(3);
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}${m === '00' ? '' : ':' + m} ${h < 12 ? 'am' : 'pm'}`;
};

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.stepper}>
      <Text style={[styles.stepLabel, { color: theme.text }]}>{label}</Text>
      <View style={styles.stepBtns}>
        <Pressable onPress={() => onChange(Math.max(min, value - 1))} accessibilityLabel={`Less, ${label}`} style={[styles.stepBtn, { backgroundColor: theme.card2 }]}>
          <Text style={[styles.stepSign, { color: theme.text }]}>−</Text>
        </Pressable>
        <Text style={[styles.stepValue, { color: theme.text }]}>{value}</Text>
        <Pressable onPress={() => onChange(Math.min(max, value + 1))} accessibilityLabel={`More, ${label}`} style={[styles.stepBtn, { backgroundColor: theme.card2 }]}>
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
      style={[wide ? styles.dateCell : styles.dayCell, { backgroundColor: on ? theme.text : theme.card2 }]}
    >
      <Text style={[styles.cellText, { color: on ? theme.bg : theme.muted }]}>{label}</Text>
    </Pressable>
  );
}

/** A card that shows a one-line summary and opens to its options when tapped. */
function Section({ title, summary, open, onToggle, children }: { title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.section, { backgroundColor: theme.card }]}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.sectionHead}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.sectionTitle, { color: theme.muted }]}>{title}</Text>
          <Text style={[styles.sectionSummary, { color: theme.text }]} numberOfLines={2}>
            {summary}
          </Text>
        </View>
        <Chevron color={theme.muted} dir={open ? 'up' : 'down'} size={18} />
      </Pressable>
      {open ? <View style={styles.sectionBody}>{children}</View> : null}
    </View>
  );
}

/** A tappable option row with a radio dot. */
function Option({ label, hint, on, onPress }: { label: string; hint?: string; on: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} style={styles.option}>
      <View style={[styles.radio, { borderColor: on ? theme.accent : theme.line }]}>
        {on ? <View style={[styles.radioDot, { backgroundColor: theme.accent }]} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionText, { color: theme.text }]}>{label}</Text>
        {hint && on ? <Text style={[styles.hint, { color: theme.muted }]}>{hint}</Text> : null}
      </View>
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
  const [times, setTimes] = useState(start.schedule === 'EVERY_N_DAYS' ? 3 : start.timesPerPeriod ?? 3);
  const [everyDays, setEveryDays] = useState(start.schedule === 'EVERY_N_DAYS' ? start.timesPerPeriod ?? 2 : 2);
  const [everyHours, setEveryHours] = useState(start.everyHours ?? 2);
  const [from, setFrom] = useState(start.windowFrom ?? '08:00');
  const [until, setUntil] = useState(start.windowUntil ?? '22:00');
  const [rule, setRule] = useState<MoneyRule>(start.moneyRule ?? 'NO_SPEND');
  const [categoryId, setCategoryId] = useState<string | null>(start.categoryId ?? null);
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : '');
  const [reminders, setReminders] = useState<string[]>(start.reminders ?? []);
  const [newTime, setNewTime] = useState('');
  const [open, setOpen] = useState<'when' | 'remind' | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isNew = !existing;
  const effectiveKind: HabitKind = schedule === 'HOURLY' ? 'COUNT' : kind;
  const fromOk = normalizeTime(from);
  const untilOk = normalizeTime(until);
  const hourSlots = fromOk && untilOk ? slots(fromOk, untilOk, everyHours) : [];
  const schedules = kind === 'MONEY' ? SCHEDULES.filter((s) => s.id !== 'HOURLY') : SCHEDULES;
  const toggleSection = (s: 'when' | 'remind') => setOpen(open === s ? null : s);

  const applyStarter = (input: HabitInput) => {
    setEmoji(input.emoji);
    setName(input.name);
    setKind(input.kind);
    setTarget(input.target ?? 8);
    setSchedule(input.schedule);
    if (input.weekdaysMask) setWeekdays(input.weekdaysMask);
    if (input.monthDaysMask) setMonthDays(input.monthDaysMask);
    if (input.timesPerPeriod) (input.schedule === 'EVERY_N_DAYS' ? setEveryDays : setTimes)(input.timesPerPeriod);
    if (input.everyHours) setEveryHours(input.everyHours);
    if (input.windowFrom) setFrom(input.windowFrom);
    if (input.windowUntil) setUntil(input.windowUntil);
    if (input.moneyRule) setRule(input.moneyRule);
    setReminders(input.reminders);
    setError('');
  };

  const whenSummary = (() => {
    switch (schedule) {
      case 'DAILY':
        return 'Every day';
      case 'WEEKDAYS':
        if (weekdays === 0b0011111) return 'Weekdays (Mon–Fri)';
        if (weekdays === 0b1100000) return 'Weekends';
        return WEEKDAY_SHORT.filter((_, i) => weekdays & (1 << i)).join(', ') || 'Pick the days';
      case 'TIMES_PER_WEEK':
        return times === 1 ? 'Once a week' : `${times} times a week`;
      case 'EVERY_N_DAYS':
        return everyDays === 2 ? 'Every other day' : `Every ${everyDays} days`;
      case 'MONTH_DAYS': {
        const days = Array.from({ length: 31 }, (_, i) => i + 1).filter((d) => monthDays & (1 << (d - 1)));
        return days.length ? `Monthly on the ${days.map(ordinal).join(', ')}` : 'Pick the dates';
      }
      case 'TIMES_PER_MONTH':
        return times === 1 ? 'Once a month' : `${times} times a month`;
      case 'HOURLY':
        return `Every ${everyHours === 1 ? 'hour' : `${everyHours} hours`}, ${from}–${until}${hourSlots.length ? ` (${hourSlots.length} times)` : ''}`;
    }
  })();
  const remindSummary =
    reminders.length === 0
      ? 'No reminders'
      : reminders.length > 3
        ? `${reminders.length} times, ${timeLabel(reminders[0])} – ${timeLabel(reminders[reminders.length - 1])}`
        : reminders.map(timeLabel).join(', ');

  const toggleTime = (t: string) => setReminders((r) => (r.includes(t) ? r.filter((x) => x !== t) : [...r, t].sort()));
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
    if (kind === 'MONEY' && rule === 'NO_CATEGORY' && !categoryId) return setError('Pick the category to avoid');
    if (kind === 'MONEY' && rule === 'UNDER_AMOUNT' && !(Number(amount) > 0)) return setError('Enter the amount to stay under');
    const input: HabitInput = {
      name: name.trim(),
      emoji: emoji || '✅',
      color: start.color || HABIT_COLOR,
      kind: effectiveKind,
      target: effectiveKind === 'COUNT' ? target : 1,
      schedule,
      weekdaysMask: weekdays,
      monthDaysMask: monthDays,
      timesPerPeriod: schedule === 'EVERY_N_DAYS' ? everyDays : times,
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
      if (!ok) setNote('Notifications are off for Daywise, so reminders won’t ring. Turn them on in your phone’s settings.');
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
            <Text style={{ fontSize: 18 }}>{e}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={[styles.label, { color: theme.muted }]}>How do you track it?</Text>
      <View style={styles.kinds}>
        {(existing?.kind === 'MONEY' ? [...KINDS, MONEY_KIND] : KINDS).map((k) => {
          const on = effectiveKind === k.id;
          return (
            <Pressable
              key={k.id}
              onPress={() => {
                setKind(k.id);
                if (schedule === 'HOURLY' && k.id !== 'COUNT') setSchedule('DAILY');
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${k.title}, for example ${k.example}`}
              style={[styles.kind, { backgroundColor: on ? theme.accent : theme.card }]}
            >
              <Text style={[styles.kindIcon, { color: on ? theme.onAccent : theme.text }]}>{k.icon}</Text>
              <Text style={[styles.kindTitle, { color: on ? theme.onAccent : theme.text }]}>{k.title}</Text>
              <Text style={[styles.kindExample, { color: on ? theme.onAccent : theme.muted }]} numberOfLines={1}>
                {k.example}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {effectiveKind === 'COUNT' && schedule !== 'HOURLY' ? (
        <View style={[styles.section, { backgroundColor: theme.card, padding: 14 }]}>
          <Stepper label="Goal each day" value={target} min={1} max={100} onChange={setTarget} />
        </View>
      ) : null}

      {kind === 'MONEY' ? (
        <View style={[styles.section, styles.sectionBody, { backgroundColor: theme.card, paddingTop: 14 }]}>
          <Text style={[styles.sectionTitle, { color: theme.muted }]}>It ticks itself when you…</Text>
          {RULES.map((r) => (
            <Option key={r.id} label={r.label} hint={r.hint} on={rule === r.id} onPress={() => setRule(r.id)} />
          ))}
          {rule === 'NO_CATEGORY' || rule === 'UNDER_AMOUNT' ? (
            <View style={styles.chips}>
              {rule === 'UNDER_AMOUNT' ? <Chip onCard label="All spending" selected={categoryId == null} onPress={() => setCategoryId(null)} /> : null}
              {categories.map((c) => (
                <Chip onCard key={c.id} label={`${c.emoji} ${c.name}`} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
              ))}
            </View>
          ) : null}
          {rule === 'UNDER_AMOUNT' ? (
            <Field label="Less than (₹ a day)" value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder="e.g. 300" style={{ backgroundColor: theme.card2 }} />
          ) : null}
        </View>
      ) : null}

      <Section title="HOW OFTEN" summary={whenSummary} open={open === 'when'} onToggle={() => toggleSection('when')}>
        {schedules.map((s) => (
          <View key={s.id}>
            <Option
              label={s.label}
              on={schedule === s.id}
              onPress={() => {
                setSchedule(s.id);
                if (s.id === 'HOURLY' && reminders.length === 0 && hourSlots.length > 0) setReminders(hourSlots);
              }}
            />
            {schedule === s.id && s.id === 'WEEKDAYS' ? (
              <View style={styles.days}>
                {WEEKDAYS.map((d, i) => (
                  <Toggle key={i} label={d} a11y={WEEKDAY_NAMES[i]} on={!!(weekdays & (1 << i))} onPress={() => setWeekdays(weekdays ^ (1 << i))} />
                ))}
              </View>
            ) : null}
            {schedule === s.id && s.id === 'EVERY_N_DAYS' ? <Stepper label="Every … days" value={everyDays} min={2} max={30} onChange={setEveryDays} /> : null}
            {schedule === s.id && s.id === 'TIMES_PER_WEEK' ? <Stepper label="Times a week" value={times} min={1} max={7} onChange={setTimes} /> : null}
            {schedule === s.id && s.id === 'TIMES_PER_MONTH' ? <Stepper label="Times a month" value={times} min={1} max={31} onChange={setTimes} /> : null}
            {schedule === s.id && s.id === 'MONTH_DAYS' ? (
              <View style={styles.dates}>
                {Array.from({ length: 31 }, (_, i) => (
                  <Toggle key={i} wide label={String(i + 1)} a11y={`Day ${i + 1}`} on={!!(monthDays & (1 << i))} onPress={() => setMonthDays(monthDays ^ (1 << i))} />
                ))}
              </View>
            ) : null}
            {schedule === s.id && s.id === 'HOURLY' ? (
              <View style={{ gap: 10 }}>
                <Stepper label="Every … hours" value={everyHours} min={1} max={12} onChange={setEveryHours} />
                <View style={styles.two}>
                  <View style={{ flex: 1 }}>
                    <Field label="From" value={from} onChangeText={setFrom} onBlur={() => fromOk && setFrom(fromOk)} placeholder="08:00" keyboardType="numbers-and-punctuation" style={{ backgroundColor: theme.card2 }} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Until" value={until} onChangeText={setUntil} onBlur={() => untilOk && setUntil(untilOk)} placeholder="22:00" keyboardType="numbers-and-punctuation" style={{ backgroundColor: theme.card2 }} />
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        ))}
      </Section>

      <Section title="REMIND ME" summary={remindSummary} open={open === 'remind'} onToggle={() => toggleSection('remind')}>
        <View style={styles.chips}>
          {QUICK_TIMES.map((q) => (
            <Chip onCard key={q.t} label={q.label} selected={reminders.includes(q.t)} onPress={() => toggleTime(q.t)} />
          ))}
          {reminders
            .filter((t) => !QUICK_TIMES.some((q) => q.t === t))
            .map((t) => (
              <Chip key={t} label={`${timeLabel(t)}  ×`} selected onPress={() => toggleTime(t)} />
            ))}
        </View>
        <View style={styles.two}>
          <View style={{ flex: 1 }}>
            <Field
              label="Another time"
              value={newTime}
              onChangeText={setNewTime}
              onSubmitEditing={addTime}
              placeholder="e.g. 07:30"
              style={{ backgroundColor: theme.card2 }}
              keyboardType="numbers-and-punctuation"
              returnKeyType="done"
            />
          </View>
          <Pressable onPress={addTime} accessibilityRole="button" style={[styles.addTime, { backgroundColor: theme.card2 }]}>
            <Text style={[styles.addTimeText, { color: theme.text }]}>Add</Text>
          </Pressable>
        </View>
        {schedule === 'HOURLY' && hourSlots.length > 0 ? <Chip onCard label="At every slot" onPress={() => setReminders(hourSlots)} /> : null}
        <Text style={[styles.hint, { color: theme.muted }]}>
          {remindersSupported ? 'They ring on the habit’s days, even offline.' : 'Reminders ring in the Android app, not in this web version.'}
        </Text>
      </Section>

      {isNew && !params.preset ? (
        <>
          <Text style={[styles.label, { color: theme.muted }]}>Or start from an idea</Text>
          <View style={styles.chips}>
            {STARTERS.map((s) => (
              <Chip
                key={s.key}
                label={s.label}
                selected={name === s.input.name}
                left={<Text style={{ fontSize: 14 }}>{s.input.emoji}</Text>}
                onPress={() => applyStarter(s.input)}
              />
            ))}
          </View>
        </>
      ) : null}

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
  label: { fontFamily: fonts.semibold, fontSize: 13, marginTop: 4 },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  emojiInput: { width: 64, height: 64, borderRadius: 20, borderWidth: 2, fontSize: 30, textAlign: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hint: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  kinds: { flexDirection: 'row', gap: 8 },
  kind: { flex: 1, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  kindIcon: { fontFamily: fonts.extrabold, fontSize: 22, height: 30 },
  kindTitle: { fontFamily: fonts.bold, fontSize: 15 },
  kindExample: { fontFamily: fonts.medium, fontSize: 11 },
  section: { borderRadius: 20 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.8 },
  sectionSummary: { fontFamily: fonts.bold, fontSize: 16, marginTop: 2 },
  sectionBody: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  option: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 6 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  optionText: { fontFamily: fonts.semibold, fontSize: 15 },
  days: { flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 34, paddingVertical: 4, gap: 4 },
  dates: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 34, paddingVertical: 4 },
  dayCell: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dateCell: { width: 36, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontFamily: fonts.bold, fontSize: 13 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  stepBtns: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontFamily: fonts.extrabold, fontSize: 20 },
  stepValue: { fontFamily: fonts.extrabold, fontSize: 18, minWidth: 28, textAlign: 'center' },
  two: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  addTime: { height: 48, borderRadius: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  addTimeText: { fontFamily: fonts.bold, fontSize: 15 },
});
