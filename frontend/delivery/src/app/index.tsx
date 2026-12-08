import { useEffect } from 'react';
import { router } from 'expo-router';

import { getMe } from '@/lib/api';
import { LoadingView, Screen } from '@/components/ui';
import { useLanguage } from '@/lib/preferences';

// Auth gate: a signed-in delivery driver goes to their deliveries,
// everyone else (including other roles) goes to the login screen.
export default function Index() {
  const { t } = useLanguage();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await getMe();
        if (!active) return;
        if (me.role === 'delivery_man') {
          router.replace('/deliveries');
        } else {
          router.replace('/login');
        }
      } catch {
        if (!active) return;
        router.replace('/login');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <LoadingView label={t('index.loading')} />
    </Screen>
  );
}
