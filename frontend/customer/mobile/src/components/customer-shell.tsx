import { Link, usePathname, type Href } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import type { PropsWithChildren, ReactNode } from 'react';
import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const tabRoutes = [
  { path: '/', label: 'Home', icon: 'home' },
  { path: '/restaurants', label: 'Restaurants', icon: 'restaurant' },
  { path: '/cart', label: 'Cart', icon: 'shopping-cart' },
  { path: '/profile', label: 'Profile', icon: 'person' },
] as const;

export function ScreenFrame({
  children,
  showTabs = true,
}: PropsWithChildren<{ showTabs?: boolean }>) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      <View style={styles.content}>{children}</View>
      {showTabs && <BottomTabs bottomInset={insets.bottom} />}
    </SafeAreaView>
  );
}

function BottomTabs({ bottomInset }: { bottomInset: number }) {
  const pathname = usePathname();
  const theme = useTheme();
  const [pressedPath, setPressedPath] = useState<string | null>(null);

  return (
    <View style={[styles.tabs, { backgroundColor: theme.background, borderTopColor: theme.backgroundElement, paddingBottom: Math.max(bottomInset, 8) }]}>
      {tabRoutes.map(({ path, label, icon }) => {
        const selected = path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);
        return (
          <Link key={path} href={path as Href} asChild>
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPressIn={() => setPressedPath(path)}
              onPressOut={() => setPressedPath(null)}
              // A Link asChild child must receive a single flattened style:
              // expo-router's Slot throws on array styles and silently drops
              // function styles on web, so the pressed state is tracked here
              // and merged into one plain object.
              style={StyleSheet.flatten([
                styles.tab,
                pressedPath === path && styles.pressed,
                selected && { backgroundColor: theme.backgroundSelected },
              ])}
            >
              <MaterialIcons name={icon} size={24} color={selected ? Brand.primary : theme.textSecondary} />
            </Pressable>
          </Link>
        );
      })}
    </View>
  );
}

export function PageScroll({ children, contentStyle }: PropsWithChildren<{ contentStyle?: object }>) {
  const theme = useTheme();
  return (
    <ScrollView
      style={[styles.page, { backgroundColor: theme.background }]}
      contentContainerStyle={[styles.pageScrollContent, contentStyle]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: object }>) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.backgroundElement }, style]}>{children}</View>;
}

export function SectionTitle({
  eyebrow,
  title,
  description,
  align,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'right';
}) {
  const theme = useTheme();
  const textAlign = align ?? 'left';

  return (
    <View style={[styles.sectionTitle, { alignItems: textAlign === 'right' ? 'flex-end' : 'flex-start' }]}>
      {eyebrow ? <Text style={[styles.eyebrow, { textAlign }]}>{eyebrow}</Text> : null}
      <Text style={[styles.sectionHeading, { color: theme.text, textAlign }]}>{title}</Text>
      {description ? <Text style={[styles.description, { color: theme.textSecondary, textAlign }]}>{description}</Text> : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: string;
  style?: object;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.primaryButton, disabled && styles.disabled, pressed && !disabled && styles.pressed, style]}
    >
      {icon ? <Text style={styles.buttonIcon}>{icon}</Text> : null}
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function InlineMessage({ children, tone = 'error' }: PropsWithChildren<{ tone?: 'error' | 'success' }>) {
  const color = tone === 'error' ? Brand.danger : Brand.success;
  return (
    <Text accessibilityRole={tone === 'error' ? 'alert' : 'text'} style={[styles.message, { color, backgroundColor: `${color}12` }]}>
      {children}
    </Text>
  );
}

export function LoadingState({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={Brand.primary} />
      <Text style={[styles.description, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  secureTextEntry,
  autoCapitalize = 'none',
  textContentType,
  autoComplete,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  textContentType?: TextInputProps['textContentType'];
  autoComplete?: TextInputProps['autoComplete'];
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: theme.text, textAlign: 'left' }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        textContentType={textContentType}
        autoComplete={autoComplete}
        style={[styles.input, { backgroundColor: theme.backgroundElement, color: theme.text, textAlign: 'left' }]}
      />
    </View>
  );
}

export function BodyText({ children, style }: PropsWithChildren<{ style?: object }>) {
  const theme = useTheme();
  return <Text style={[styles.body, { color: theme.textSecondary, textAlign: 'left' }, style]}>{children}</Text>;
}

export function InlineAction({ href, children }: PropsWithChildren<{ href: '/login' | '/signup' | '/forgot-password' | '/terms' | '/privacy' }>) {
  return (
    <Link href={href} asChild>
      <Text style={styles.actionLink}>{children}</Text>
    </Link>
  );
}

export function EmptyState({ icon, title, action }: { icon: string; title: string; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <Card style={styles.emptyState}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      {action}
    </Card>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  tabs: {
    minHeight: 60,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 7,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  tab: {
    minWidth: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  page: {
    flex: 1,
  },
  pageScrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 22,
    gap: 20,
  },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${Brand.primary}16`,
  },
  sectionTitle: {
    gap: 8,
  },
  eyebrow: {
    color: Brand.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  sectionHeading: {
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '900',
  },
  description: {
    fontSize: 14,
    lineHeight: 23,
  },
  primaryButton: {
    minHeight: 50,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: Brand.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryButtonText: {
    color: Brand.white,
    fontWeight: '900',
    fontSize: 15,
  },
  buttonIcon: {
    fontSize: 17,
    color: Brand.white,
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.5,
  },
  message: {
    overflow: 'hidden',
    borderRadius: 14,
    padding: 13,
    fontSize: 13,
    lineHeight: 20,
  },
  loading: {
    minHeight: 130,
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: {
    gap: 8,
  },
  fieldLabel: {
    fontWeight: '800',
    fontSize: 13,
  },
  input: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${Brand.primary}25`,
    fontSize: 15,
  },
  body: {
    fontSize: 14,
    lineHeight: 24,
  },
  actionLink: {
    color: Brand.primary,
    fontSize: 14,
    fontWeight: '900',
  },
  emptyState: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 30,
  },
  emptyIcon: {
    fontSize: 40,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
});
