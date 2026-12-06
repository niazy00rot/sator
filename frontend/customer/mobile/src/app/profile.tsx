import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, InlineAction, InlineMessage, LoadingState, PageScroll, PrimaryButton, ScreenFrame, SectionTitle } from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { apiRequest, getErrorMessage, getErrorStatus } from '@/lib/api';

type Profile = { id: string; name: string; email: string; phone: string; role: string };
type ProfileResponse = { data: Profile };

export default function ProfileScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [error, setError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const theme = useTheme();

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    setUnauthenticated(false);
    try {
      const response = await apiRequest<ProfileResponse>('/api/auth/me');
      setProfile(response.data);
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        setUnauthenticated(true);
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

  const logout = async () => {
    setLoggingOut(true);
    setError('');
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
      setProfile(null);
      setUnauthenticated(true);
      router.replace('/');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'Could not log out. Please try again.'));
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <ScreenFrame>
      <PageScroll>
        <SectionTitle title="Your profile" description="View your account information." />
        {loading ? <LoadingState label="Loading your profile…" /> : null}
        {error ? <InlineMessage>{error}</InlineMessage> : null}
        {!loading && unauthenticated ? (
          <Card style={styles.unauthenticated}>
            <Text style={[styles.unauthenticatedText, { color: theme.textSecondary, textAlign: 'left' }]}>Please log in to continue.</Text>
            <PrimaryButton label="Log in" onPress={() => router.push('/login')} />
            <View style={styles.signupPrompt}>
              <Text style={[styles.signupPromptText, { color: theme.textSecondary }]}>Don’t have an account?</Text>
              <InlineAction href="/signup">Sign up</InlineAction>
            </View>
          </Card>
        ) : null}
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
            <PrimaryButton label={loggingOut ? 'Logging out…' : 'Log out'} disabled={loggingOut} onPress={() => void logout()} />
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
  unauthenticated: { gap: 16 },
  unauthenticatedText: { lineHeight: 23 },
  signupPrompt: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  signupPromptText: { fontSize: 13 },
  profileCard: { alignItems: 'center', gap: 9, paddingVertical: 26 },
  avatar: { width: 76, height: 76, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.primary },
  avatarText: { color: '#FFFFFF', fontSize: 33, fontWeight: '900' },
  name: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  email: { fontSize: 13 },
  details: { paddingVertical: 4 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: `${Brand.primary}20` },
  rowText: { flex: 1, gap: 5 },
  rowLabel: { fontSize: 11, fontWeight: '700' },
  rowValue: { fontSize: 14, fontWeight: '800' },
  rowIcon: { color: Brand.primary, fontSize: 25 },
});
