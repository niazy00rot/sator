/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import { Platform } from 'react-native';

export const Brand = {
  primary: '#E43C00',
  primaryDark: '#B92F00',
  cream: '#FFFCF8',
  surface: '#F3EDE2',
  dark: '#171411',
  white: '#FFFFFF',
  success: '#1E7B34',
  danger: '#C81E1E',
} as const;

export const Colors = {
  light: {
    text: '#171411',
    background: '#FFFCF8',
    backgroundElement: '#F3EDE2',
    backgroundSelected: '#F3EDE2',
    textSecondary: '#6B6156',
  },
  dark: {
    text: '#FFF8F0',
    background: '#171411',
    backgroundElement: '#262019',
    backgroundSelected: '#322A20',
    textSecondary: '#B0A696',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
