import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Card, PageScroll, PrimaryButton, ScreenFrame } from '@/components/customer-shell';
import { useTheme } from '@/hooks/use-theme';

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  return (
    <ScreenFrame showTabs={false}>
      <PageScroll contentStyle={styles.content}>
        <Card style={styles.card}>
          <Text style={styles.icon}>🔐</Text>
          <Text style={[styles.title, { color: theme.text, textAlign: 'left' }]}>Forgot password?</Text>
          <Text style={[styles.description, { color: theme.textSecondary, textAlign: 'left' }]}>Password recovery is not available yet. Please contact support for help accessing your account.</Text>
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
