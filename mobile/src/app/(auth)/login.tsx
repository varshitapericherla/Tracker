import { useState } from 'react';
import { Text } from 'react-native';
import { Link } from 'expo-router';
import { AuthForm } from '@/components/AuthForm';
import { Button, ErrorText, Field, SlowHint } from '@/components/ui';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const { theme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthForm
      title="Welcome back"
      subtitle="Sign in to see where your money goes."
      footer={
        <Text style={{ color: theme.muted, fontFamily: fonts.medium, fontSize: 14 }}>
          New here?{' '}
          <Link href="/signup" style={{ color: theme.text, fontFamily: fonts.bold }}>
            Create an account
          </Link>
        </Text>
      }
    >
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" onSubmitEditing={submit} />
      <ErrorText>{error}</ErrorText>
      <Button label="Sign in" onPress={submit} loading={busy} disabled={!email || !password} />
      <SlowHint active={busy} />
    </AuthForm>
  );
}
