import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  usePathname,
  useRouter,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { LoadingView, Screen } from '@/components/ui';
import { getMe, logout } from '@/lib/api';
import { PreferencesProvider, usePreferences } from '@/lib/preferences';
import { useTheme } from '@/hooks/use-theme';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { ready, resolvedScheme } = usePreferences();
  const theme = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    (async () => {
      const current = pathnameRef.current;
      try {
        const me = await getMe();
        if (!active) return;
        if (me.role !== 'delivery_man') {
          await logout();
          if (current !== '/login') router.replace('/login');
        } else if (current === '/' || current === '/login') {
          router.replace('/deliveries');
        }
      } catch {
        if (!active) return;
        if (current !== '/login' && current !== '/') {
          router.replace('/login');
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [ready]);

  if (!ready) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }

  return (
    <ThemeProvider value={resolvedScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="deliveries/index" />
        <Stack.Screen name="deliveries/[id]" />
        <Stack.Screen name="profile" />
      </Stack>
      {!authChecked ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.guardOverlay,
            { backgroundColor: theme.background },
          ]}>
          <LoadingView />
        </View>
      ) : null}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <PreferencesProvider>
      <RootNavigator />
    </PreferencesProvider>
  );
}

const styles = StyleSheet.create({
  guardOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
