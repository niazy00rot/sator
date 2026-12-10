import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Linking,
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
  PrimaryButton,
  Screen,
  SecondaryButton,
  StatusBadge,
  formatDateTime,
  formatPrice,
} from '@/components/ui';
import {
  getDeliveryDetails,
  getErrorMessage,
  getErrorStatus,
  requireDeliveryDriver,
  updateOrderProgressFromDelivery,
  type DeliveryDetails,
  type OrderProgressStatus,
  type OrderStatus,
} from '@/lib/api';
import { reportCurrentLocation } from '@/lib/location';
import { useLanguage } from '@/lib/preferences';
import type { TranslationKey } from '@/lib/i18n';

type NextAction = {
  status: OrderProgressStatus;
  labelKey: TranslationKey;
  confirmTitleKey: TranslationKey;
  confirmMessageKey: TranslationKey;
};

const NEXT_ACTION: Partial<Record<OrderStatus, NextAction>> = {
  ASSIGNED: {
    status: 'PICKED_UP',
    labelKey: 'detail.actionPickedUp',
    confirmTitleKey: 'detail.actionPickedUpTitle',
    confirmMessageKey: 'detail.actionPickedUpMessage',
  },
  PICKED_UP: {
    status: 'DELIVERED',
    labelKey: 'detail.actionDelivered',
    confirmTitleKey: 'detail.actionDeliveredTitle',
    confirmMessageKey: 'detail.actionDeliveredMessage',
  },
};

const TIMELINE: { key: OrderStatus; labelKey: TranslationKey }[] = [
  { key: 'PENDING', labelKey: 'status.pending' },
  { key: 'ASSIGNED', labelKey: 'status.assigned' },
  { key: 'PICKED_UP', labelKey: 'status.pickedUp' },
  { key: 'DELIVERED', labelKey: 'status.delivered' },
];

const STATUS_ORDER: OrderStatus[] = [
  'PENDING',
  'ASSIGNED',
  'PICKED_UP',
  'DELIVERED',
];

export default function DeliveryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { t, language, dir } = useLanguage();
  const [details, setDetails] = useState<DeliveryDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const driver = await requireDeliveryDriver();
      if (!driver) return;
      setDetails(await getDeliveryDetails(id));
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        router.replace('/login');
        return;
      }
      setError(getErrorMessage(caughtError, t('detail.errorLoad')));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const runAction = (action: NextAction) => {
    Alert.alert(t(action.confirmTitleKey), t(action.confirmMessageKey), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.confirm'),
        onPress: () => {
          void (async () => {
            setError('');
            setActionLoading(true);
            try {
              // The status change never waits on location. The backend only
              // accepts a location while the order is picked up, so for a
              // pickup the position is reported after the change (fire and
              // forget, it now succeeds); for a delivery the last position
              // is reported first, while the order is still picked up, and
              // that call is bounded so an unanswered browser location
              // prompt cannot stall the button.
              if (action.status === 'DELIVERED') {
                await reportCurrentLocation(id);
              }
              const updated = await updateOrderProgressFromDelivery(id, action.status);
              setDetails((prev) =>
                prev
                  ? { ...prev, order: updated.order, delivery: updated.delivery }
                  : prev,
              );
              if (action.status === 'PICKED_UP') {
                void reportCurrentLocation(id);
              }
            } catch (caughtError) {
              if (getErrorStatus(caughtError) === 401) {
                router.replace('/login');
                return;
              }
              setError(
                getErrorMessage(caughtError, t('detail.errorUpdate')),
              );
            } finally {
              setActionLoading(false);
            }
          })();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <Screen>
        <LoadingView label={t('common.loadingDetails')} />
      </Screen>
    );
  }

  if (!details) {
    return (
      <Screen>
        <View style={styles.center}>
          {error ? <ErrorMessage message={error} /> : null}
          <SecondaryButton label={t('common.back')} onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const { delivery, order, restaurant } = details;
  const action = NEXT_ACTION[order.status];
  const currentIndex = STATUS_ORDER.indexOf(order.status);
  const sep = t('common.listSeparator');
  const address = [order.delivery_street, order.delivery_area, order.delivery_city]
    .filter(Boolean)
    .join(sep);
  const restaurantAddress = [
    restaurant.location || [restaurant.street, restaurant.area].filter(Boolean).join(sep),
    restaurant.city,
  ]
    .filter(Boolean)
    .join(sep);
  const timelineTime: Partial<Record<OrderStatus, string | null>> = {
    ASSIGNED: delivery.assigned_at,
    PICKED_UP: delivery.picked_up_at,
    DELIVERED: delivery.delivered_at,
  };
  const backChevron = dir === 'rtl' ? '›' : '‹';

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.back, { color: Brand.primary }]}>
            {backChevron} {t('common.back')}
          </Text>
        </TouchableOpacity>

        <View style={styles.head}>
          <Text style={[styles.title, { color: theme.text }]}>
            {t('common.orderNumber', { id: order.id.slice(0, 8) })}
          </Text>
          <StatusBadge status={order.status} />
        </View>

        {error ? <ErrorMessage message={error} /> : null}

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t('detail.statusTitle')}
          </Text>
          {TIMELINE.map((step, index) => {
            const done =
              order.status === 'DELIVERED'
                ? true
                : currentIndex >= 0 && index <= currentIndex;
            const time = timelineTime[step.key];
            return (
              <View key={step.key} style={styles.timelineRow}>
                <View
                  style={[
                    styles.timelineDot,
                    { backgroundColor: done ? Brand.success : theme.backgroundElement },
                  ]}
                />
                <View style={styles.timelineText}>
                  <Text
                    style={[
                      styles.timelineLabel,
                      { color: done ? theme.text : theme.textSecondary },
                    ]}>
                    {t(step.labelKey)}
                  </Text>
                  {time ? (
                    <Text style={[styles.timelineTime, { color: theme.textSecondary }]}>
                      {formatDateTime(time, language)}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
          {order.status === 'CANCELLED' ? (
            <Text style={[styles.cancelledNote, { color: Brand.danger }]}>
              {t('detail.cancelledNote')}
            </Text>
          ) : null}
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t('detail.restaurant')}
          </Text>
          <Text style={[styles.line, { color: theme.text }]}>{restaurant.name}</Text>
          <Text style={[styles.line, { color: theme.textSecondary }]}>
            {restaurantAddress}
          </Text>
          <TouchableOpacity
            onPress={() => void Linking.openURL(`tel:${restaurant.phone}`)}>
            <Text style={[styles.phone, { color: Brand.primary }]}>
              {restaurant.phone}
            </Text>
          </TouchableOpacity>
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t('detail.deliveryAddress')}
          </Text>
          <Text style={[styles.line, { color: theme.text }]}>{address}</Text>
          {order.delivery_building_number ? (
            <Text style={[styles.line, { color: theme.textSecondary }]}>
              {t('detail.building', { number: order.delivery_building_number })}
            </Text>
          ) : null}
          <TouchableOpacity
            onPress={() => void Linking.openURL(`tel:${order.delivery_phone}`)}>
            <Text style={[styles.phone, { color: Brand.primary }]}>
              {t('detail.customerPhone', { phone: order.delivery_phone })}
            </Text>
          </TouchableOpacity>
          {order.note ? (
            <Text style={[styles.line, { color: theme.textSecondary }]}>
              {t('detail.note', { note: order.note })}
            </Text>
          ) : null}
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t('detail.orderTitle')}
          </Text>
          {order.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <Text style={[styles.itemQty, { color: theme.text }]}>
                {item.quantity} ×
              </Text>
              <Text style={[styles.itemName, { color: theme.text }]}>
                {item.product_name}
              </Text>
              <Text style={[styles.itemPrice, { color: theme.text }]}>
                {formatPrice(item.line_total, language)}
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={[styles.line, { color: theme.textSecondary }]}>
              {t('detail.subtotal')}
            </Text>
            <Text style={[styles.line, { color: theme.text }]}>
              {formatPrice(order.subtotal, language)}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={[styles.line, { color: theme.textSecondary }]}>
              {t('detail.deliveryFee')}
            </Text>
            <Text style={[styles.line, { color: theme.text }]}>
              {formatPrice(order.delivery_fee, language)}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: theme.text }]}>
              {t('detail.total')}
            </Text>
            <Text style={[styles.totalLabel, { color: theme.text }]}>
              {formatPrice(order.total, language)}
            </Text>
          </View>
          <Text style={[styles.cod, { color: Brand.primary }]}>
            {order.payment_method === 'cash_on_delivery'
              ? t('detail.cod')
              : t('detail.paymentMethod', { method: order.payment_method ?? '—' })}
          </Text>
        </Card>

        {action ? (
          <PrimaryButton
            label={actionLoading ? t('detail.updating') : t(action.labelKey)}
            onPress={() => runAction(action)}
            disabled={actionLoading}
          />
        ) : order.status === 'DELIVERED' ? (
          <View style={styles.doneBox}>
            <Text style={[styles.doneText, { color: Brand.success }]}>
              {t('detail.deliveredDone')}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  back: { fontSize: 16, fontWeight: '800', marginBottom: 8, textAlign: 'start' },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: { fontSize: 24, fontWeight: '900', textAlign: 'start' },
  sectionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10, textAlign: 'start' },
  line: { fontSize: 15, textAlign: 'start', lineHeight: 22 },
  phone: { fontSize: 16, fontWeight: '800', marginTop: 8, textAlign: 'start' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  timelineDot: { width: 14, height: 14, borderRadius: 7 },
  timelineText: { flex: 1 },
  timelineLabel: { fontSize: 15, fontWeight: '700', textAlign: 'start' },
  timelineTime: { fontSize: 12, textAlign: 'start' },
  cancelledNote: { fontSize: 15, fontWeight: '700', marginTop: 8, textAlign: 'start' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  itemQty: { fontSize: 15, fontWeight: '800' },
  itemName: { flex: 1, fontSize: 15, textAlign: 'start' },
  itemPrice: { fontSize: 15, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#D8CFC2', marginVertical: 10 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  totalLabel: { fontSize: 17, fontWeight: '800' },
  cod: { fontSize: 15, fontWeight: '800', marginTop: 10, textAlign: 'start' },
  doneBox: { alignItems: 'center', paddingVertical: 12 },
  doneText: { fontSize: 16, fontWeight: '800' },
});
