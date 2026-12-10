import { Colors } from '@/constants/theme';
import { usePreferences } from '@/lib/preferences';

export function useTheme() {
  const { resolvedScheme } = usePreferences();
  return Colors[resolvedScheme];
}
