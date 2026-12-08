import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import {
  Card,
  ErrorMessage,
  LoadingView,
  PrimaryButton,
  Screen,
} from '@/components/ui';
import { getErrorMessage, getMe, logout, type UserProfile } from '@/lib/api';

export default function ProfileScreen() {
  const theme = useTheme();
  const [me, setMe] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getMe();
        if (active) setMe(profile);
      } catch (caughtError) {
        if (active) {
          setError(getErrorMessage(caughtError, 'تعذر تحميل بيانات الحساب.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const signOut = async () => {
    await logout();
    router.replace('/login');
  };

  if (loading) {
    return (
      <Screen>
        <LoadingView label="جاري التحميل…" />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.content}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>‹ رجوع</Text>
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>حسابي</Text>
        {error ? <ErrorMessage message={error} /> : null}
        {me ? (
          <Card>
            <Text style={[styles.label, { color: theme.textSecondary }]}>الاسم</Text>
            <Text style={[styles.value, { color: theme.text }]}>{me.name}</Text>
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              البريد الإلكتروني
            </Text>
            <Text style={[styles.value, { color: theme.text }]}>{me.email}</Text>
            <Text style={[styles.label, { color: theme.textSecondary }]}>الهاتف</Text>
            <Text style={[styles.value, { color: theme.text }]}>{me.phone}</Text>
            <Text style={[styles.label, { color: theme.textSecondary }]}>الدور</Text>
            <Text style={[styles.value, { color: theme.text }]}>سائق توصيل</Text>
          </Card>
        ) : null}
        <PrimaryButton label="تسجيل الخروج" onPress={() => void signOut()} tone="danger" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20 },
  back: { fontSize: 16, fontWeight: '800', marginBottom: 8, textAlign: 'right' },
  title: { fontSize: 26, fontWeight: '900', marginBottom: 12, textAlign: 'right' },
  label: { fontSize: 13, marginTop: 12, textAlign: 'right' },
  value: { fontSize: 17, fontWeight: '700', marginTop: 2, textAlign: 'right' },
});
