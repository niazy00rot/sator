import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Card, InlineMessage, PageScroll, PrimaryButton, ScreenFrame, TextField } from '@/components/customer-shell';
import { useTheme } from '@/hooks/use-theme';
import { forgotPassword, getErrorMessage } from '@/lib/api';

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setError('');
    if (!email.trim()) return setError('Please enter your email address.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Please enter a valid email address.');

    setLoading(true);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'Could not send the reset link. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenFrame showTabs={false}>
      <PageScroll contentStyle={styles.content}>
        <Card style={styles.card}>
          <Text style={styles.icon}>🔐</Text>
          <Text style={[styles.title, { color: theme.text, textAlign: 'left' }]}>Forgot password?</Text>
          {sent ? (
            <Text style={[styles.description, { color: theme.textSecondary, textAlign: 'left' }]}>
              If an account exists for this email, a password reset link has been sent. Check your inbox and follow the link to choose a new password.
            </Text>
          ) : (
            <>
              <Text style={[styles.description, { color: theme.textSecondary, textAlign: 'left' }]}>
                Enter the email address you signed up with and we will send you a link to reset your password.
              </Text>
              <TextField label="Email address" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
              {error ? <InlineMessage>{error}</InlineMessage> : null}
              <PrimaryButton label={loading ? 'Sending…' : 'Send reset link'} onPress={() => void submit()} disabled={loading} />
            </>
          )}
          <PrimaryButton label="Back to log in" onPress={() => router.replace('/login')} />
        </Card>
      </PageScroll>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center' },
  card: { alignItems: 'center', gap: 16 },
  icon: { fontSize: 42 },
  title: { fontSize: 24, fontWeight: '900', alignSelf: 'stretch' },
  description: { fontSize: 14, lineHeight: 23, alignSelf: 'stretch' },
});
