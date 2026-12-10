import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, InlineMessage, LoadingState, PageScroll, PrimaryButton, ScreenFrame, SectionTitle, TextField } from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { apiRequest, changePassword, getErrorMessage, getErrorStatus, logout } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type Profile = { id: string; name: string; email: string; phone: string; role: string };
type ProfileResponse = { data: Profile };

export default function ProfileScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const theme = useTheme();
  const { checkSession } = useAuth();

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiRequest<ProfileResponse>('/api/auth/customer/me');
      if (response.data.role !== 'customer') {
        // A non-customer session has no business on this screen.
        try {
          await logout();
        } catch {
          // Best-effort.
        }
        router.replace('/login');
        return;
      }
      setProfile(response.data);
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        // Session expired: the central refresh already failed, so the root
        // guard is redirecting to /login as well — go there directly.
        router.replace('/login');
      } else {
        setError(getErrorMessage(caughtError, 'Your profile could not be loaded. Please try again.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadProfile();
  }, [loadProfile]));

  const handleLogout = async () => {
    setLoggingOut(true);
    setError('');
    try {
      await logout();
      setProfile(null);
      // Clear the root guard's user too: without this it still thinks a
      // session is live after logout.
      await checkSession();
      router.replace('/');
    } catch {
      // Never leave the user staring at their profile believing the logout
      // worked: clear local state and go to /login, where the notice
      // explains the session may still be active and offers a retry.
      setProfile(null);
      router.replace(`/login?notice=${encodeURIComponent('We could not reach the server to log you out, so your session may still be active.')}&noticeKind=logout-failed`);
    } finally {
      setLoggingOut(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordError('');
    if (!currentPassword) return setPasswordError('Please enter your current password.');
    if (!newPassword) return setPasswordError('Please enter a new password.');
    if (newPassword.length < 8) return setPasswordError('The new password must be at least 8 characters.');
    if (newPassword !== confirmPassword) return setPasswordError('The new passwords do not match.');

    setChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      // Changing the password invalidates the session: log out and ask the
      // user to sign in again with the new password.
      try {
        await logout();
      } catch {
        // Best-effort: the password already changed.
      }
      setProfile(null);
      await checkSession();
      router.replace(`/login?notice=${encodeURIComponent('Your password was changed. Please log in again.')}&noticeKind=info`);
    } catch (caughtError) {
      setPasswordError(getErrorMessage(caughtError, 'Your password could not be changed. Please try again.'));
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <ScreenFrame>
      <PageScroll>
        <SectionTitle title="Your profile" description="View your account information." />
        {loading ? <LoadingState label="Loading your profile…" /> : null}
        {error ? <InlineMessage>{error}</InlineMessage> : null}
        {!loading && profile ? (
          <>
            <Card style={styles.profileCard}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{profile.name.slice(0, 1).toLocaleUpperCase()}</Text></View>
              <Text style={[styles.name, { color: theme.text }]}>{profile.name}</Text>
              <Text style={[styles.email, { color: theme.textSecondary }]}>{profile.email}</Text>
            </Card>
            <Card style={styles.details}>
              <ProfileRow label="Email address" value={profile.email || 'Not provided'} />
              <ProfileRow label="Phone number" value={profile.phone || 'Not provided'} />
              <ProfileRow label="Account type" value={profile.role || 'Not provided'} />
            </Card>
            <Card style={styles.passwordCard}>
              <Text style={[styles.passwordTitle, { color: theme.text, textAlign: 'left' }]}>Change password</Text>
              <TextField label="Current password" value={currentPassword} onChangeText={setCurrentPassword} placeholder="Enter your current password" secureTextEntry autoCapitalize="none" textContentType="password" autoComplete="password" />
              <TextField label="New password" value={newPassword} onChangeText={setNewPassword} placeholder="At least 8 characters" secureTextEntry autoCapitalize="none" textContentType="newPassword" autoComplete="password-new" />
              <TextField label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Repeat the new password" secureTextEntry autoCapitalize="none" textContentType="newPassword" autoComplete="password-new" />
              {passwordError ? <InlineMessage>{passwordError}</InlineMessage> : null}
              <PrimaryButton label={changingPassword ? 'Changing…' : 'Change password'} disabled={changingPassword} onPress={() => void handleChangePassword()} />
            </Card>
            <PrimaryButton label={loggingOut ? 'Logging out…' : 'Log out'} disabled={loggingOut} onPress={() => void handleLogout()} />
          </>
        ) : null}
      </PageScroll>
    </ScreenFrame>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={styles.profileRow}>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: theme.textSecondary, textAlign: 'left' }]}>{label}</Text>
        <Text style={[styles.rowValue, { color: theme.text, textAlign: 'left' }]}>{value}</Text>
      </View>
      <Text style={styles.rowIcon}>•</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  profileCard: { alignItems: 'center', gap: 9, paddingVertical: 26 },
  avatar: { width: 76, height: 76, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.primary },
  avatarText: { color: '#FFFFFF', fontSize: 33, fontWeight: '900' },
  name: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  email: { fontSize: 13 },
  details: { paddingVertical: 4 },
  passwordCard: { gap: 14 },
  passwordTitle: { fontSize: 17, fontWeight: '900' },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: `${Brand.primary}20` },
  rowText: { flex: 1, gap: 5 },
  rowLabel: { fontSize: 11, fontWeight: '700' },
  rowValue: { fontSize: 14, fontWeight: '800' },
  rowIcon: { color: Brand.primary, fontSize: 25 },
});
