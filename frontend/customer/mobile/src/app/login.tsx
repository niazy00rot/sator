import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { InlineAction, InlineMessage, PageScroll, PrimaryButton, ScreenFrame, TextField } from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage, getErrorStatus, getMe, login, logout } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type NoticeKind = 'info' | 'logout-failed';

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function LoginScreen() {
  const params = useLocalSearchParams<{ notice?: string; noticeKind?: string }>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(firstParam(params.notice) ?? '');
  const [noticeKind, setNoticeKind] = useState<NoticeKind>(
    firstParam(params.noticeKind) === 'logout-failed' ? 'logout-failed' : 'info',
  );
  const [retryingLogout, setRetryingLogout] = useState(false);
  const theme = useTheme();
  const { checkSession } = useAuth();

  const retryLogout = async () => {
    setError('');
    setRetryingLogout(true);
    try {
      await logout();
      setNotice('Logged out successfully.');
      setNoticeKind('info');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'Still could not reach the server. Please try again.'));
    } finally {
      setRetryingLogout(false);
    }
  };

  const submit = async () => {
    setError('');
    setNotice('');
    if (!email.trim()) return setError('Please enter your email address.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Please enter a valid email address.');
    if (!password) return setError('Please enter your password.');

    setLoading(true);
    try {
      const response = await login(email.trim(), password);
      if (response.user.role !== 'customer') {
        try {
          await logout();
        } catch {
          // Best-effort: the wrong-role session is ended if reachable.
        }
        setPassword('');
        setError('This app is for customers. Please log in with a customer account.');
        return;
      }
      // Verify the session cookie actually landed: on plain-http origins
      // that are not localhost the browser drops Secure cookies, so login
      // returns 200 but the very next call is unauthenticated.
      try {
        const me = await getMe();
        if (me.role !== 'customer') {
          try {
            await logout();
          } catch {
            // Best-effort.
          }
          setPassword('');
          setError('This app is for customers. Please log in with a customer account.');
          return;
        }
      } catch (meError) {
        setPassword('');
        if (getErrorStatus(meError) === 401) {
          setError('Signed in, but the session could not be saved on this device. On web, open the app via localhost or https and try again.');
        } else {
          setError(getErrorMessage(meError, 'Signed in, but your session could not be verified. Please try again.'));
        }
        return;
      }
      // Tell the root auth guard the session is live: it only checks once
      // at launch, so without this it still thinks the user is logged out
      // and bounces every protected page (/cart, /profile) back to login.
      await checkSession();
      setPassword('');
      router.replace('/');
    } catch (caughtError) {
      setPassword('');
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
        <TextField label="Email address" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
        <TextField label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" secureTextEntry autoCapitalize="none" textContentType="password" autoComplete="password" />
        <Link href="/forgot-password" asChild>
          <Text style={StyleSheet.flatten([styles.forgot, { textAlign: 'right' }])}>Forgot password?</Text>
        </Link>
        {notice ? <InlineMessage tone={noticeKind === 'logout-failed' ? 'error' : 'success'}>{notice}</InlineMessage> : null}
        {noticeKind === 'logout-failed' && notice ? (
          <PrimaryButton label={retryingLogout ? 'Retrying…' : 'Retry logout'} onPress={() => void retryLogout()} disabled={retryingLogout} />
        ) : null}
        {error ? <InlineMessage>{error}</InlineMessage> : null}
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
