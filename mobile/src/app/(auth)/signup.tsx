import { useState } from 'react';
import { Text } from 'react-native';
import { Link } from 'expo-router';
import { AuthForm } from '@/components/AuthForm';
import { Button, ErrorText, Field, SlowHint } from '@/components/ui';
import { useAuth } from '@/auth/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

export default function SignupScreen() {
  const { signUp } = useAuth();
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (password.length < 8) return setError('Password must be at least 8 characters');
    setBusy(true);
    try {
      await signUp(name, email, password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthForm
      title="Create your account"
      subtitle="Track spending in seconds. You get a starter set of categories you can change any time."
      footer={
        <Text style={{ color: theme.muted, fontFamily: fonts.medium, fontSize: 14 }}>
          Already have an account?{' '}
          <Link href="/login" style={{ color: theme.text, fontFamily: fonts.bold }}>
            Sign in
          </Link>
        </Text>
      }
    >
      <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" hint="At least 8 characters" />
      <ErrorText>{error}</ErrorText>
      <Button label="Create account" onPress={submit} loading={busy} disabled={!name || !email || !password} />
      <SlowHint active={busy} />
    </AuthForm>
  );
}
