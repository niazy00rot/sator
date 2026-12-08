import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  ErrorMessage,
  PrimaryButton,
  Screen,
  SecondaryButton,
  TextField,
} from '@/components/ui';
import {
  getErrorMessage,
  getErrorStatus,
  getMe,
  login,
  logout,
} from '@/lib/api';
import { useLanguage } from '@/lib/preferences';

export default function LoginScreen() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [logoutRetryDone, setLogoutRetryDone] = useState(false);
  const [retryingLogout, setRetryingLogout] = useState(false);
  const theme = useTheme();
  const params = useLocalSearchParams<{
    passwordChanged?: string;
    logoutFailed?: string;
  }>();

  // Derived from the route params (no effect): the profile screen sends the
  // user here with ?passwordChanged=1 after a password change, or
  // ?logoutFailed=1 when the logout call failed.
  const showPasswordChanged = params.passwordChanged === '1';
  const showLogoutFailed = params.logoutFailed === '1' && !logoutRetryDone;

  const submit = async () => {
    setError('');
    if (!email.trim()) return setError(t('login.errorEmailRequired'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError(t('login.errorEmailInvalid'));
    }
    if (!password) return setError(t('login.errorPasswordRequired'));

    setLoading(true);
    let loggedIn = false;
    try {
      await login(email.trim(), password);
      loggedIn = true;
      const me = await getMe();
      if (me.role !== 'delivery_man') {
        // Same pattern as the restaurant/admin web apps: a valid login with
        // the wrong role is logged out again instead of entering the app.
        await logout();
        setPassword('');
        setError(t('login.errorNotDriver'));
        return;
      }
      router.replace('/deliveries');
    } catch (caughtError) {
      setPassword('');
      if (loggedIn) {
        // The login cookie was set but the follow-up /me failed: drop the
        // half-open session instead of leaving the user "logged in".
        await logout();
        if (getErrorStatus(caughtError) === 401) {
          // The cookie was not stored (plain-http web origin with Secure
          // cookies): say so instead of a generic login failure.
          setError(t('login.errorSessionNotStored'));
          return;
        }
      }
      setError(getErrorMessage(caughtError, t('login.errorFailed')));
    } finally {
      setLoading(false);
    }
  };

  const retryLogout = async () => {
    setRetryingLogout(true);
    const ok = await logout();
    setRetryingLogout(false);
    if (ok) setLogoutRetryDone(true);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>{t('login.eyebrow')}</Text>
        <Text style={[styles.title, { color: theme.text }]}>{t('login.title')}</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {t('login.subtitle')}
        </Text>
        <TextField
          label={t('login.emailLabel')}
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextField
          label={t('login.passwordLabel')}
          value={password}
          onChangeText={setPassword}
          placeholder={t('login.passwordPlaceholder')}
          secureTextEntry
          autoCapitalize="none"
        />
        {showPasswordChanged ? (
          <Text style={[styles.notice, { color: Brand.success }]}>
            {t('login.passwordChanged')}
          </Text>
        ) : null}
        {error ? <ErrorMessage message={error} /> : null}
        {showLogoutFailed ? (
          <View style={styles.logoutFailed}>
            <ErrorMessage message={t('login.logoutFailed')} />
            <SecondaryButton
              label={retryingLogout ? t('common.loading') : t('login.retryLogout')}
              onPress={() => void retryLogout()}
            />
          </View>
        ) : null}
        <PrimaryButton
          label={loading ? t('login.submitting') : t('login.submit')}
          onPress={() => void submit()}
          disabled={loading}
        />
        <View style={styles.hint}>
          <Text style={[styles.hintText, { color: theme.textSecondary }]}>
            {t('login.forgotHint')}
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  eyebrow: { color: Brand.primary, fontWeight: '900', fontSize: 13, textAlign: 'start' },
  title: { fontSize: 32, fontWeight: '900', marginBottom: 6, textAlign: 'start' },
  subtitle: { fontSize: 15, marginBottom: 16, textAlign: 'start', lineHeight: 22 },
  notice: { fontSize: 14, fontWeight: '700', marginVertical: 8, textAlign: 'start' },
  logoutFailed: { marginVertical: 4 },
  hint: { marginTop: 8, alignItems: 'center' },
  hintText: { fontSize: 13, textAlign: 'center' },
});
