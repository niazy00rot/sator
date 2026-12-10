import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { InlineAction, InlineMessage, PageScroll, PrimaryButton, ScreenFrame, TextField } from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getErrorMessage, getErrorStatus, getMe, register } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function SignupScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const theme = useTheme();
  const { checkSession } = useAuth();

  const submit = async () => {
    setError('');
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const normalizedPhone = phone.replace(/[\s()-]/g, '');
    if (!trimmedName) return setError('Please enter your full name.');
    if (trimmedName.length < 3) return setError('Name must be at least 3 characters.');
    if (!trimmedEmail) return setError('Please enter your email address.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) return setError('Please enter a valid email address.');
    if (!phone.trim()) return setError('Please enter your phone number.');
    if (!/^\+?[0-9]{8,15}$/.test(normalizedPhone)) return setError('Please enter a valid phone number.');
    if (!password) return setError('Please enter a password.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    if (!acceptedTerms) return setError('You must agree to the terms and privacy policy.');

    setLoading(true);
    try {
      await register(trimmedName, trimmedEmail, phone.trim(), password);
      // Verify the session cookie actually landed before entering the app:
      // if it was dropped (plain-http origin), send the user to log in with
      // an explanation instead of a home screen that thinks they are out.
      try {
        const me = await getMe();
        if (me.role !== 'customer') {
          setPassword('');
          router.replace(`/login?notice=${encodeURIComponent('Your account was created. Please log in.')}&noticeKind=info`);
          return;
        }
      } catch (meError) {
        setPassword('');
        if (getErrorStatus(meError) === 401) {
          router.replace(`/login?notice=${encodeURIComponent('Your account was created, but the session could not be saved on this device. Please log in.')}&noticeKind=info`);
        } else {
          router.replace(`/login?notice=${encodeURIComponent('Your account was created. Please log in.')}&noticeKind=info`);
        }
        return;
      }
      // Same as login: tell the root auth guard the session is live, or it
      // keeps thinking the user is logged out and bounces protected pages
      // back to login.
      await checkSession();
      setPassword('');
      router.replace('/');
    } catch (caughtError) {
      setPassword('');
      setError(getErrorMessage(caughtError, 'Unable to create your account. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenFrame showTabs={false}>
      <PageScroll contentStyle={styles.content}>
        <Text style={[styles.eyebrow, { textAlign: 'left' }]}>Create an account</Text>
        <Text style={[styles.title, { color: theme.text, textAlign: 'left' }]}>Create an account</Text>
        <Text style={[styles.description, { color: theme.textSecondary, textAlign: 'left' }]}>Join Sator and discover great restaurants near you.</Text>
        <TextField label="Full name" value={name} onChangeText={setName} placeholder="Enter your name" autoCapitalize="words" />
        <TextField label="Email address" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
        <TextField label="Phone number" value={phone} onChangeText={setPhone} placeholder="+20xxxxxxxxxx" keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" />
        <TextField label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry textContentType="newPassword" autoComplete="password-new" />
        <View style={styles.termsRow}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acceptedTerms }}
            onPress={() => setAcceptedTerms((current) => !current)}
            style={[styles.checkbox, { borderColor: acceptedTerms ? Brand.primary : theme.textSecondary, backgroundColor: acceptedTerms ? Brand.primary : 'transparent' }]}
          >
            {acceptedTerms ? <Text style={styles.checkmark}>✓</Text> : null}
          </Pressable>
          <Text style={[styles.termsText, { color: theme.textSecondary, textAlign: 'left' }]}>
            I agree to the{' '}
            <InlineAction href="/terms">Terms and Conditions</InlineAction>{' '}
            and{' '}
            <InlineAction href="/privacy">Privacy Policy</InlineAction>
          </Text>
        </View>
        {error ? <InlineMessage>{error}</InlineMessage> : null}
        <PrimaryButton label={loading ? 'Creating account…' : 'Create account'} onPress={() => void submit()} disabled={loading} />
        <View style={styles.prompt}>
          <Text style={[styles.promptText, { color: theme.textSecondary }]}>Already have an account?</Text>
          <InlineAction href="/login">Log in</InlineAction>
        </View>
      </PageScroll>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingBottom: 36 },
  eyebrow: { color: Brand.primary, fontWeight: '900', fontSize: 13 },
  title: { fontSize: 31, fontWeight: '900' },
  description: { fontSize: 14, lineHeight: 22 },
  termsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  checkmark: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  termsText: { flex: 1, fontSize: 12, lineHeight: 22 },
  prompt: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 5 },
  promptText: { fontSize: 13 },
});
