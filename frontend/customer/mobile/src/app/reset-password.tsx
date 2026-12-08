import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Card, InlineMessage, PageScroll, PrimaryButton, ScreenFrame, TextField } from '@/components/customer-shell';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage, resetPassword } from '@/lib/api';

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

// Opened from the link in the password-reset email:
// /reset-password?token=...
export default function ResetPasswordScreen() {
  const theme = useTheme();
  const token = firstParam(useLocalSearchParams<{ token?: string }>().token) ?? '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setError('');
    if (!token) return setError('This reset link is invalid or expired. Please request a new one.');
    if (!newPassword) return setError('Please enter a new password.');
    if (newPassword.length < 8) return setError('The new password must be at least 8 characters.');
    if (newPassword !== confirmPassword) return setError('The new passwords do not match.');

    setLoading(true);
    try {
      await resetPassword(token, newPassword);
      setNewPassword('');
      setConfirmPassword('');
      router.replace(`/login?notice=${encodeURIComponent('Your password was reset. Please log in.')}&noticeKind=info`);
    } catch (caughtError) {
      setNewPassword('');
      setConfirmPassword('');
      setError(getErrorMessage(caughtError, 'Could not reset your password. The link may have expired — please request a new one.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenFrame showTabs={false}>
      <PageScroll contentStyle={styles.content}>
        <Card style={styles.card}>
          <Text style={styles.icon}>🔐</Text>
          <Text style={[styles.title, { color: theme.text, textAlign: 'left' }]}>Reset password</Text>
          <Text style={[styles.description, { color: theme.textSecondary, textAlign: 'left' }]}>
            Choose a new password for your account.
          </Text>
          <TextField label="New password" value={newPassword} onChangeText={setNewPassword} placeholder="At least 8 characters" secureTextEntry autoCapitalize="none" textContentType="newPassword" autoComplete="password-new" />
          <TextField label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Repeat the new password" secureTextEntry autoCapitalize="none" textContentType="newPassword" autoComplete="password-new" />
          {error ? <InlineMessage>{error}</InlineMessage> : null}
          <PrimaryButton label={loading ? 'Resetting…' : 'Reset password'} onPress={() => void submit()} disabled={loading} />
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
