import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  Card,
  ErrorMessage,
  LoadingView,
  PrimaryButton,
  Screen,
  TextField,
} from '@/components/ui';
import {
  changePassword,
  getErrorMessage,
  getErrorStatus,
  getMe,
  logout,
  type UserProfile,
} from '@/lib/api';
import { useLanguage, usePreferences, type ThemePreference } from '@/lib/preferences';
import type { Language, TranslationKey } from '@/lib/i18n';

function roleLabel(
  role: string,
  t: (key: TranslationKey) => string,
): string {
  switch (role) {
    case 'delivery_man':
      return t('common.roleDeliveryMan');
    case 'customer':
      return t('common.roleCustomer');
    case 'restaurant_owner':
      return t('common.roleRestaurantOwner');
    case 'admin':
      return t('common.roleAdmin');
    default:
      return role;
  }
}

function OptionChips({
  options,
}: {
  options: { label: string; selected: boolean; onPress: () => void }[];
}) {
  const theme = useTheme();
  return (
    <View style={styles.chips}>
      {options.map((option) => (
        <TouchableOpacity
          key={option.label}
          style={[
            styles.chip,
            {
              backgroundColor: option.selected
                ? Brand.primary
                : theme.backgroundElement,
            },
          ]}
          onPress={option.onPress}>
          <Text
            style={[
              styles.chipText,
              { color: option.selected ? Brand.white : theme.text },
            ]}>
            {option.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function ProfileScreen() {
  const theme = useTheme();
  const { t, language, setLanguage, dir } = useLanguage();
  const { themePreference, setThemePreference } = usePreferences();
  const [me, setMe] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getMe();
        if (!active) return;
        if (profile.role !== 'delivery_man') {
          await logout();
          router.replace('/login');
          return;
        }
        setMe(profile);
      } catch (caughtError) {
        if (!active) return;
        if (getErrorStatus(caughtError) === 401) {
          router.replace('/login');
          return;
        }
        setError(getErrorMessage(caughtError, t('profile.errorLoad')));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [t]);

  const signOut = async () => {
    const ok = await logout();
    router.replace(ok ? '/login' : '/login?logoutFailed=1');
  };

  const submitChangePassword = async () => {
    setChangeError('');
    if (!currentPassword) {
      return setChangeError(t('profile.errorCurrentRequired'));
    }
    if (newPassword.length < 8) {
      return setChangeError(t('profile.errorNewTooShort'));
    }
    if (newPassword !== confirmPassword) {
      return setChangeError(t('profile.errorConfirmMismatch'));
    }
    setChanging(true);
    try {
      await changePassword(currentPassword, newPassword);
      // The password changed: sign out and ask for a fresh login with it.
      await logout();
      router.replace('/login?passwordChanged=1');
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        router.replace('/login');
        return;
      }
      setChangeError(
        getErrorMessage(caughtError, t('profile.errorChangeFailed')),
      );
    } finally {
      setChanging(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <LoadingView label={t('common.loading')} />
      </Screen>
    );
  }

  const backChevron = dir === 'rtl' ? '›' : '‹';
  const languageOptions: { label: string; value: Language }[] = [
    { label: 'العربية', value: 'ar' },
    { label: 'English', value: 'en' },
  ];
  const themeOptions: { label: string; value: ThemePreference }[] = [
    { label: t('profile.themeSystem'), value: 'system' },
    { label: t('profile.themeLight'), value: 'light' },
    { label: t('profile.themeDark'), value: 'dark' },
  ];

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>
            {backChevron} {t('common.back')}
          </Text>
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>{t('profile.title')}</Text>
        {error ? <ErrorMessage message={error} /> : null}
        {me ? (
          <Card>
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              {t('profile.name')}
            </Text>
            <Text style={[styles.value, { color: theme.text }]}>{me.name}</Text>
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              {t('profile.email')}
            </Text>
            <Text style={[styles.value, { color: theme.text }]}>{me.email}</Text>
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              {t('profile.phone')}
            </Text>
            <Text style={[styles.value, { color: theme.text }]}>{me.phone}</Text>
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              {t('profile.role')}
            </Text>
            <Text style={[styles.value, { color: theme.text }]}>
              {roleLabel(me.role, t)}
            </Text>
          </Card>
        ) : null}

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t('profile.settings')}
          </Text>
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            {t('profile.language')}
          </Text>
          <OptionChips
            options={languageOptions.map((option) => ({
              label: option.label,
              selected: language === option.value,
              onPress: () => void setLanguage(option.value),
            }))}
          />
          <Text style={[styles.note, { color: theme.textSecondary }]}>
            {t('profile.languageNote')}
          </Text>
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            {t('profile.theme')}
          </Text>
          <OptionChips
            options={themeOptions.map((option) => ({
              label: option.label,
              selected: themePreference === option.value,
              onPress: () => void setThemePreference(option.value),
            }))}
          />
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t('profile.changePassword')}
          </Text>
          <TextField
            label={t('profile.currentPassword')}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            autoCapitalize="none"
          />
          <TextField
            label={t('profile.newPassword')}
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            autoCapitalize="none"
          />
          <TextField
            label={t('profile.confirmPassword')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            autoCapitalize="none"
          />
          {changeError ? <ErrorMessage message={changeError} /> : null}
          <PrimaryButton
            label={changing ? t('profile.savingPassword') : t('profile.savePassword')}
            onPress={() => void submitChangePassword()}
            disabled={changing}
          />
        </Card>

        <PrimaryButton
          label={t('profile.logout')}
          onPress={() => void signOut()}
          tone="danger"
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32 },
  back: { fontSize: 16, fontWeight: '800', marginBottom: 8, textAlign: 'start' },
  title: { fontSize: 26, fontWeight: '900', marginBottom: 12, textAlign: 'start' },
  sectionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10, textAlign: 'start' },
  label: { fontSize: 13, marginTop: 12, textAlign: 'start' },
  value: { fontSize: 17, fontWeight: '700', marginTop: 2, textAlign: 'start' },
  note: { fontSize: 12, marginTop: 6, textAlign: 'start' },
  chips: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  chip: { borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16 },
  chipText: { fontSize: 14, fontWeight: '700' },
});
