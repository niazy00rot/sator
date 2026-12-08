import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  ErrorMessage,
  PrimaryButton,
  Screen,
  TextField,
} from '@/components/ui';
import { getErrorMessage, getMe, login, logout } from '@/lib/api';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const theme = useTheme();

  const submit = async () => {
    setError('');
    if (!email.trim()) return setError('من فضلك أدخل البريد الإلكتروني.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('من فضلك أدخل بريدًا إلكترونيًا صحيحًا.');
    }
    if (!password) return setError('من فضلك أدخل كلمة المرور.');

    setLoading(true);
    try {
      await login(email.trim(), password);
      const me = await getMe();
      if (me.role !== 'delivery_man') {
        // Same pattern as the restaurant/admin web apps: a valid login with
        // the wrong role is logged out again instead of entering the app.
        await logout();
        setError('هذا الحساب ليس حساب سائق توصيل.');
        return;
      }
      router.replace('/deliveries');
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'تعذر تسجيل الدخول. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>SATOR · التوصيل</Text>
        <Text style={[styles.title, { color: theme.text }]}>تسجيل الدخول</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          سجّل دخولك بحساب سائق التوصيل لعرض الطلبات المعيّنة لك.
        </Text>
        <TextField
          label="البريد الإلكتروني"
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <TextField
          label="كلمة المرور"
          value={password}
          onChangeText={setPassword}
          placeholder="أدخل كلمة المرور"
          secureTextEntry
          autoCapitalize="none"
        />
        {error ? <ErrorMessage message={error} /> : null}
        <PrimaryButton
          label={loading ? 'جاري تسجيل الدخول…' : 'تسجيل الدخول'}
          onPress={() => void submit()}
          disabled={loading}
        />
        <View style={styles.hint}>
          <Text style={[styles.hintText, { color: theme.textSecondary }]}>
            لو نسيت كلمة المرور، تواصل مع إدارة المطعم.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  eyebrow: { color: Brand.primary, fontWeight: '900', fontSize: 13, textAlign: 'right' },
  title: { fontSize: 32, fontWeight: '900', marginBottom: 6, textAlign: 'right' },
  subtitle: { fontSize: 15, marginBottom: 16, textAlign: 'right', lineHeight: 22 },
  hint: { marginTop: 8, alignItems: 'center' },
  hintText: { fontSize: 13, textAlign: 'center' },
});
