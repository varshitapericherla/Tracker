import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { useMe, useUpdateMe } from '@/api/hooks';
import { Screen } from '@/components/Screen';
import { BackHeader, Button, ErrorText, Field, Loading } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

/** Name, monthly budget and the day the budget cycle starts. */
export default function ProfileScreen() {
  const { theme } = useTheme();
  const { data: me, isLoading } = useMe();
  const update = useUpdateMe();
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [cycle, setCycle] = useState('1');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!me) return;
    setName(me.name);
    setBudget(me.monthlyBudget != null ? String(me.monthlyBudget) : '');
    setCycle(String(me.cycleStartDay));
  }, [me]);

  const save = () => {
    setError('');
    const day = Number(cycle);
    if (!name.trim()) return setError('Name can’t be empty');
    if (!Number.isInteger(day) || day < 1 || day > 28) return setError('Cycle start must be a day from 1 to 28');
    const b = budget.trim() === '' ? null : Number(budget);
    if (b != null && (!Number.isFinite(b) || b < 0)) return setError('Budget must be a positive number');
    update.mutate(
      { name: name.trim(), cycleStartDay: day, ...(b == null ? { clearBudget: true } : { monthlyBudget: b }) },
      { onSuccess: () => router.back(), onError: (e) => setError(e.message) },
    );
  };

  if (isLoading) return <Screen><Loading /></Screen>;

  return (
    <Screen>
      <BackHeader label="Settings" />
      <Text style={{ fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.5, color: theme.text }}>Profile & budget</Text>
      <Field label="Name" value={name} onChangeText={setName} />
      <Field label="Email" value={me?.email ?? ''} editable={false} style={{ opacity: 0.6 }} />
      <Field
        label="Monthly budget (₹)"
        value={budget}
        onChangeText={(v) => setBudget(v.replace(/[^0-9.]/g, ''))}
        keyboardType="decimal-pad"
        placeholder="e.g. 10000"
        hint="Leave empty for no budget."
      />
      <Field
        label="Cycle starts on day"
        value={cycle}
        onChangeText={(v) => setCycle(v.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        hint="Your budget and monthly totals reset on this day (1–28). Use your salary day if you like."
      />
      <ErrorText>{error}</ErrorText>
      <Button label="Save" onPress={save} loading={update.isPending} />
    </Screen>
  );
}
