import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  Card,
  ErrorMessage,
  LoadingView,
  Screen,
  StatusBadge,
  formatDateTime,
  formatPrice,
} from '@/components/ui';
import {
  getErrorMessage,
  getErrorStatus,
  getOrdersForDeliveries,
  listAssignedDeliveries,
  requireDeliveryDriver,
  type Delivery,
  type OrderStatus,
  type Order,
  type UserProfile,
} from '@/lib/api';
import { useLanguage } from '@/lib/preferences';
import type { TranslationKey } from '@/lib/i18n';

type Filter = 'all' | OrderStatus;

const FILTER_KEYS: { key: Filter; labelKey: TranslationKey }[] = [
  { key: 'all', labelKey: 'deliveries.filterAll' },
  { key: 'PENDING', labelKey: 'status.pending' },
  { key: 'ASSIGNED', labelKey: 'status.assigned' },
  { key: 'PICKED_UP', labelKey: 'status.pickedUp' },
  { key: 'DELIVERED', labelKey: 'status.delivered' },
  { key: 'CANCELLED', labelKey: 'status.cancelled' },
];

export default function DeliveriesScreen() {
  const theme = useTheme();
  const { t, language } = useLanguage();
  const [me, setMe] = useState<UserProfile | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [orders, setOrders] = useState<Map<string, Order>>(new Map());
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (showSpinner: boolean) => {
    setError('');
    if (showSpinner) setLoading(true);
    try {
      const profile = await requireDeliveryDriver();
      if (!profile) return;
      setMe(profile);
      const page = await listAssignedDeliveries(1, 50);
      setDeliveries(page.items);
      setOrders(await getOrdersForDeliveries(page.items));
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        router.replace('/login');
        return;
      }
      setError(getErrorMessage(caughtError, t('deliveries.errorLoad')));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    void load(false);
  };

  const visible = filter === 'all'
    ? deliveries
    : deliveries.filter((d) => orders.get(d.id)?.status === filter);

  const renderItem = ({ item }: { item: Delivery }) => {
    const order = orders.get(item.id);
    const sep = t('common.listSeparator');
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => router.push(`/deliveries/${item.id}`)}>
        <Card>
          <View style={styles.cardHead}>
            {order ? <StatusBadge status={order.status} /> : null}
            <Text style={[styles.cardDate, { color: theme.textSecondary }]}>
              {formatDateTime(item.assigned_at ?? item.created_at, language)}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            {order
              ? t('common.orderNumber', { id: order.id.slice(0, 8) })
              : t('common.orderFallback')}
          </Text>
          {order ? (
            <>
              <Text style={[styles.cardLine, { color: theme.textSecondary }]}>
                {order.delivery_city}{sep}{order.delivery_area}{sep}
                {order.delivery_street}
              </Text>
              <Text style={[styles.cardTotal, { color: theme.text }]}>
                {t('deliveries.totalLabel', {
                  total: formatPrice(order.total, language),
                })}
              </Text>
            </>
          ) : (
            <Text style={[styles.cardLine, { color: theme.textSecondary }]}>
              {t('deliveries.loadingOrder')}
            </Text>
          )}
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={[styles.greeting, { color: theme.textSecondary }]}>
            {t('deliveries.greeting')}
          </Text>
          <Text style={[styles.name, { color: theme.text }]}>
            {me?.name ?? t('common.roleDeliveryMan')}
          </Text>
        </View>
        <Link href="/profile" asChild>
          <TouchableOpacity
            style={StyleSheet.flatten([
              styles.profileButton,
              { borderColor: theme.textSecondary },
            ])}>
            <Text style={[styles.profileButtonText, { color: theme.text }]}>
              {t('deliveries.myAccount')}
            </Text>
          </TouchableOpacity>
        </Link>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
        style={styles.filtersScroll}>
        {FILTER_KEYS.map((item) => {
          const active = filter === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? Brand.primary : theme.backgroundElement,
                },
              ]}
              onPress={() => setFilter(item.key)}>
              <Text
                style={[
                  styles.chipText,
                  { color: active ? Brand.white : theme.text },
                ]}>
                {t(item.labelKey)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading ? (
        <LoadingView label={t('common.loadingDeliveries')} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {error ? '' : t('deliveries.empty')}
              </Text>
              {error ? <ErrorMessage message={error} /> : null}
            </View>
          }
        />
      )}
      {!loading && error && deliveries.length > 0 ? (
        <ErrorMessage message={error} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  greeting: { fontSize: 14, textAlign: 'start' },
  name: { fontSize: 22, fontWeight: '900', textAlign: 'start' },
  profileButton: {
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  profileButtonText: { fontSize: 14, fontWeight: '700' },
  filtersScroll: { flexGrow: 0, marginTop: 8 },
  filters: { paddingHorizontal: 16, gap: 8 },
  chip: { borderRadius: 20, paddingVertical: 8, paddingHorizontal: 16 },
  chipText: { fontSize: 14, fontWeight: '700' },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardDate: { fontSize: 12 },
  cardTitle: { fontSize: 18, fontWeight: '800', marginTop: 8, textAlign: 'start' },
  cardLine: { fontSize: 14, marginTop: 4, textAlign: 'start', lineHeight: 20 },
  cardTotal: { fontSize: 16, fontWeight: '800', marginTop: 8, textAlign: 'start' },
  empty: { alignItems: 'center', padding: 24 },
  emptyText: { fontSize: 15, textAlign: 'center' },
});
