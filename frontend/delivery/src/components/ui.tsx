import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { DeliveryStatus } from '@/lib/api';
import { dateLocale, type Language, type TranslationKey } from '@/lib/i18n';
import { useLanguage } from '@/lib/preferences';

export function Screen({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      {children}
    </SafeAreaView>
  );
}

export function LoadingView({ label }: { label?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={Brand.primary} />
      {label ? (
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>{label}</Text>
      ) : null}
    </View>
  );
}

export function ErrorMessage({ message }: { message: string }) {
  return (
    <View style={[styles.errorBox, { backgroundColor: '#FBE2D8' }]}>
      <Text style={[styles.errorText, { color: Brand.danger }]}>{message}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  tone,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'danger';
}) {
  return (
    <TouchableOpacity
      style={[
        styles.button,
        { backgroundColor: tone === 'danger' ? Brand.danger : Brand.primary },
        disabled ? styles.buttonDisabled : null,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}>
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

export function SecondaryButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <TouchableOpacity
      style={[styles.secondaryButton, { borderColor: theme.textSecondary }]}
      onPress={onPress}
      activeOpacity={0.85}>
      <Text style={[styles.secondaryButtonText, { color: theme.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: theme.text }]}>{label}</Text>
      <TextInput
        style={[
          styles.input,
          {
            color: theme.text,
            borderColor: theme.textSecondary,
            backgroundColor: theme.backgroundElement,
            textAlign: 'start',
          },
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
      />
    </View>
  );
}

const STATUS_META: Record<
  DeliveryStatus,
  { labelKey: TranslationKey; background: string; color: string }
> = {
  pending: { labelKey: 'status.pending', background: '#F3EDE2', color: '#746E68' },
  assigned: { labelKey: 'status.assigned', background: '#FBE2D8', color: '#C93200' },
  picked_up: { labelKey: 'status.pickedUp', background: '#FBE2D8', color: '#C93200' },
  on_the_way: { labelKey: 'status.onTheWay', background: '#FBE2D8', color: '#C93200' },
  delivered: { labelKey: 'status.delivered', background: '#DDF0E4', color: '#17834D' },
  cancelled: { labelKey: 'status.cancelled', background: '#F3EDE2', color: '#C52C2C' },
};

export function StatusBadge({ status }: { status: DeliveryStatus }) {
  const { t } = useLanguage();
  const meta = STATUS_META[status];
  return (
    <View style={[styles.badge, { backgroundColor: meta.background }]}>
      <Text style={[styles.badgeText, { color: meta.color }]}>
        {t(meta.labelKey)}
      </Text>
    </View>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundElement },
      ]}>
      {children}
    </View>
  );
}

export function formatPrice(value: number, language: Language) {
  return `${value.toFixed(2)} ${language === 'ar' ? 'ج.م' : 'EGP'}`;
}

export function formatDateTime(value: string | null, language: Language) {
  if (!value) return '—';
  const date = new Date(value);
  return date.toLocaleString(dateLocale(language), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 15 },
  errorBox: { borderRadius: 10, padding: 12, marginVertical: 8 },
  errorText: { fontSize: 14, fontWeight: '700', textAlign: 'start' },
  button: {
    borderRadius: 12,
    paddingVertical: 15,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginVertical: 8,
  },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: Brand.white, fontSize: 17, fontWeight: '800' },
  secondaryButton: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1,
    marginVertical: 8,
  },
  secondaryButtonText: { fontSize: 16, fontWeight: '700' },
  field: { marginVertical: 8 },
  fieldLabel: { fontSize: 14, fontWeight: '700', marginBottom: 6, textAlign: 'start' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  badge: { borderRadius: 20, paddingVertical: 4, paddingHorizontal: 12 },
  badgeText: { fontSize: 13, fontWeight: '800' },
  card: { borderRadius: 14, borderWidth: 1, padding: 16, marginVertical: 6 },
});
