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
  getMe,
  getOrdersForDeliveries,
  listAssignedDeliveries,
  type Delivery,
  type DeliveryStatus,
  type Order,
  type UserProfile,
} from '@/lib/api';

type Filter = 'all' | DeliveryStatus;

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'assigned', label: 'تم التعيين' },
  { key: 'picked_up', label: 'تم الاستلام' },
  { key: 'on_the_way', label: 'في الطريق' },
  { key: 'delivered', label: 'تم التوصيل' },
];

export default function DeliveriesScreen() {
  const theme = useTheme();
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
      const [profile, page] = await Promise.all([
        getMe(),
        listAssignedDeliveries(1, 50),
      ]);
      setMe(profile);
      setDeliveries(page.items);
      setOrders(await getOrdersForDeliveries(page.items));
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'تعذر تحميل التوصيلات. حاول مرة أخرى.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
    : deliveries.filter((d) => d.status === filter);

  const renderItem = ({ item }: { item: Delivery }) => {
    const order = orders.get(item.id);
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => router.push(`/deliveries/${item.id}`)}>
        <Card>
          <View style={styles.cardHead}>
            <StatusBadge status={item.status} />
            <Text style={[styles.cardDate, { color: theme.textSecondary }]}>
              {formatDateTime(item.assigned_at ?? item.created_at)}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: theme.text }]}>
            {order ? `طلب #${order.id.slice(0, 8)}` : 'طلب'}
          </Text>
          {order ? (
            <>
              <Text style={[styles.cardLine, { color: theme.textSecondary }]}>
                {order.delivery_city}، {order.delivery_area}، {order.delivery_street}
              </Text>
              <Text style={[styles.cardTotal, { color: theme.text }]}>
                الإجمالي: {formatPrice(order.total)}
              </Text>
            </>
          ) : (
            <Text style={[styles.cardLine, { color: theme.textSecondary }]}>
              جاري تحميل تفاصيل الطلب…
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
          <Text style={[styles.greeting, { color: theme.textSecondary }]}>أهلاً،</Text>
          <Text style={[styles.name, { color: theme.text }]}>{me?.name ?? 'سائق التوصيل'}</Text>
        </View>
        <Link href="/profile" asChild>
          <TouchableOpacity
            style={StyleSheet.flatten([
              styles.profileButton,
              { borderColor: theme.textSecondary },
            ])}>
            <Text style={[styles.profileButtonText, { color: theme.text }]}>حسابي</Text>
          </TouchableOpacity>
        </Link>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
        style={styles.filtersScroll}>
        {FILTERS.map((item) => {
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
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading ? (
        <LoadingView label="جاري تحميل التوصيلات…" />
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
                {error
                  ? ''
                  : 'لا توجد توصيلات معيّنة لك في هذه الحالة.'}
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
  greeting: { fontSize: 14, textAlign: 'right' },
  name: { fontSize: 22, fontWeight: '900', textAlign: 'right' },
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
  cardTitle: { fontSize: 18, fontWeight: '800', marginTop: 8, textAlign: 'right' },
  cardLine: { fontSize: 14, marginTop: 4, textAlign: 'right', lineHeight: 20 },
  cardTotal: { fontSize: 16, fontWeight: '800', marginTop: 8, textAlign: 'right' },
  empty: { alignItems: 'center', padding: 24 },
  emptyText: { fontSize: 15, textAlign: 'center' },
});
