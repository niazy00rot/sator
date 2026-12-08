// App preferences: language (ar/en) and theme (system/light/dark).
// Both are persisted in AsyncStorage. Language switches also switch the
// layout direction: RTL is applied with I18nManager and the app is reloaded,
// because React Native only picks up a direction change on reload.
// At startup the stored language is applied BEFORE the first render (the
// splash screen stays up until then), so no reload is needed on cold start.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { I18nManager, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reloadAppAsync } from 'expo';
import { getLocales } from 'expo-localization';
import * as Updates from 'expo-updates';

import { useColorScheme } from '@/hooks/use-color-scheme';
import {
  ar,
  en,
  translate,
  type Language,
  type TranslationKey,
  type TranslationValues,
  type Translations,
} from '@/lib/i18n';

export type ThemePreference = 'system' | 'light' | 'dark';

const LANGUAGE_KEY = 'sator-delivery:language';
const THEME_KEY = 'sator-delivery:theme-preference';

const dictionaries: Record<Language, Translations> = { ar, en };

function isRTLLanguage(language: Language): boolean {
  return language === 'ar';
}

/** Device language, falling back to Arabic (the app's default). */
function deviceLanguage(): Language {
  try {
    const code = getLocales()[0]?.languageCode ?? 'en';
    return code === 'ar' ? 'ar' : 'en';
  } catch {
    return 'ar';
  }
}

/**
 * Apply the layout direction for a language. Returns true when the flag
 * actually changed (the caller then needs a reload for it to take effect
 * on already-rendered content).
 */
function applyRTL(language: Language): boolean {
  const shouldBeRTL = isRTLLanguage(language);
  if (shouldBeRTL !== I18nManager.isRTL) {
    I18nManager.allowRTL(shouldBeRTL);
    I18nManager.forceRTL(shouldBeRTL);
    return true;
  }
  return false;
}

/**
 * Reload the whole app. `Updates.reloadAsync()` only works in release
 * builds with updates enabled — it rejects in Expo Go and dev — so fall
 * back to `reloadAppAsync()` there, and to a page reload on web.
 */
export async function reloadApp(): Promise<void> {
  if (Platform.OS === 'web') {
    window.location.reload();
    return;
  }
  try {
    await Updates.reloadAsync();
  } catch {
    await reloadAppAsync();
  }
}

type PreferencesContextValue = {
  /** False until the stored preferences have been loaded. */
  ready: boolean;
  language: Language;
  setLanguage: (language: Language) => Promise<void>;
  t: (key: TranslationKey, values?: TranslationValues) => string;
  dir: 'rtl' | 'ltr';
  themePreference: ThemePreference;
  setThemePreference: (preference: ThemePreference) => Promise<void>;
  /** Resolved 'light' | 'dark' after applying the preference. */
  resolvedScheme: 'light' | 'dark';
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [ready, setReady] = useState(false);
  const [language, setLanguageState] = useState<Language>('ar');
  const [themePreference, setThemePreferenceState] =
    useState<ThemePreference>('system');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [storedLanguage, storedTheme] = await Promise.all([
          AsyncStorage.getItem(LANGUAGE_KEY),
          AsyncStorage.getItem(THEME_KEY),
        ]);
        const resolvedLanguage: Language =
          storedLanguage === 'ar' || storedLanguage === 'en'
            ? storedLanguage
            : deviceLanguage();
        const resolvedTheme: ThemePreference =
          storedTheme === 'light' ||
          storedTheme === 'dark' ||
          storedTheme === 'system'
            ? storedTheme
            : 'system';
        if (!active) return;
        // Nothing is rendered yet (children wait for `ready`), so applying
        // the direction now takes effect without a reload.
        applyRTL(resolvedLanguage);
        setLanguageState(resolvedLanguage);
        setThemePreferenceState(resolvedTheme);
      } catch {
        // Storage failure: keep the Arabic/system defaults.
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(
    async (next: Language) => {
      if (next === language) return;
      await AsyncStorage.setItem(LANGUAGE_KEY, next);
      const changed = applyRTL(next);
      setLanguageState(next);
      if (changed) {
        await reloadApp();
      }
    },
    [language],
  );

  const setThemePreference = useCallback(async (next: ThemePreference) => {
    await AsyncStorage.setItem(THEME_KEY, next);
    setThemePreferenceState(next);
  }, []);

  const t = useCallback(
    (key: TranslationKey, values?: TranslationValues) =>
      translate(dictionaries[language], key, values),
    [language],
  );

  const resolvedScheme: 'light' | 'dark' =
    themePreference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : themePreference;

  const value = useMemo<PreferencesContextValue>(
    () => ({
      ready,
      language,
      setLanguage,
      t,
      dir: isRTLLanguage(language) ? 'rtl' : 'ltr',
      themePreference,
      setThemePreference,
      resolvedScheme,
    }),
    [ready, language, setLanguage, t, themePreference, setThemePreference, resolvedScheme],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error('usePreferences must be used within PreferencesProvider');
  }
  return context;
}

export function useLanguage() {
  const { language, setLanguage, t, dir } = usePreferences();
  return { language, setLanguage, t, dir };
}
