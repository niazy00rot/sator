import { Link, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InlineAction, InlineMessage, PageScroll, PrimaryButton, ScreenFrame, TextField } from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { apiRequest, getErrorMessage } from '@/lib/api';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const theme = useTheme();

  const submit = async () => {
    setError('');
    setSuccess('');
    if (!email.trim()) return setError('Please enter your email address.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Please enter a valid email address.');
    if (!password) return setError('Please enter your password.');

    setLoading(true);
    try {
      await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      setSuccess('Welcome back');
      router.replace('/');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'Unable to log in. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenFrame showTabs={false}>
      <PageScroll contentStyle={styles.content}>
        <Text style={[styles.eyebrow, { textAlign: 'left' }]}>SATOR · Welcome back</Text>
        <Text style={[styles.title, { color: theme.text, textAlign: 'left' }]}>Log in</Text>
        <TextField label="Email address" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" />
        <TextField label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry autoCapitalize="none" />
        <Link href="/forgot-password" asChild>
          <Text style={[styles.forgot, { textAlign: 'right' }]}>Forgot password?</Text>
        </Link>
        {error ? <InlineMessage>{error}</InlineMessage> : null}
        {success ? <InlineMessage tone="success">{success}</InlineMessage> : null}
        <PrimaryButton label={loading ? 'Signing in…' : 'Log in'} onPress={() => void submit()} disabled={loading} />
        <View style={styles.prompt}>
          <Text style={[styles.promptText, { color: theme.textSecondary }]}>Don’t have an account?</Text>
          <InlineAction href="/signup">Sign up</InlineAction>
        </View>
      </PageScroll>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', paddingBottom: 36 },
  eyebrow: { color: Brand.primary, fontWeight: '900', fontSize: 13 },
  title: { fontSize: 32, fontWeight: '900', marginBottom: 6 },
  forgot: { color: Brand.primary, fontWeight: '800', fontSize: 13 },
  prompt: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 6 },
  promptText: { fontSize: 13 },
});
