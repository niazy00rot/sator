/**
 * App theme palette. Follows the user's theme preference (system / light /
 * dark) from PreferencesProvider — not just the system color scheme.
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { usePreferences } from '@/lib/preferences';

export function useTheme() {
  const { resolvedScheme } = usePreferences();
  return Colors[resolvedScheme];
}
