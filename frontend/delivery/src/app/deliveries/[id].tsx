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
  updateDeliveryStatus,
  type DeliveryDetails,
  type DeliveryStatus,
} from '@/lib/api';
import { reportCurrentLocation } from '@/lib/location';

type NextAction = {
  status: DeliveryStatus;
  label: string;
  confirmTitle: string;
  confirmMessage: string;
  reportLocation: boolean;
};

const NEXT_ACTION: Partial<Record<DeliveryStatus, NextAction>> = {
  assigned: {
    status: 'picked_up',
    label: 'استلمت الطلب',
    confirmTitle: 'تأكيد الاستلام',
    confirmMessage: 'هل استلمت الطلب من المطعم؟ لا يمكن التراجع عن هذا الإجراء.',
    reportLocation: true,
  },
  picked_up: {
    status: 'on_the_way',
    label: 'في الطريق',
    confirmTitle: 'تأكيد التحرك',
    confirmMessage: 'هل تحركت بالطلب نحو العميل؟ لا يمكن التراجع عن هذا الإجراء.',
    reportLocation: false,
  },
  on_the_way: {
    status: 'delivered',
    label: 'تم التوصيل',
    confirmTitle: 'تأكيد التوصيل',
    confirmMessage: 'هل وصل الطلب إلى العميل؟ لا يمكن التراجع عن هذا الإجراء.',
    reportLocation: true,
  },
};

const TIMELINE: { key: DeliveryStatus; label: string }[] = [
  { key: 'assigned', label: 'تم التعيين' },
  { key: 'picked_up', label: 'تم الاستلام' },
  { key: 'on_the_way', label: 'في الطريق' },
  { key: 'delivered', label: 'تم التوصيل' },
];

const STATUS_ORDER: DeliveryStatus[] = [
  'assigned',
  'picked_up',
  'on_the_way',
  'delivered',
];

export default function DeliveryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [details, setDetails] = useState<DeliveryDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      setDetails(await getDeliveryDetails(id));
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'تعذر تحميل تفاصيل التوصيل.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const runAction = (action: NextAction) => {
    Alert.alert(action.confirmTitle, action.confirmMessage, [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'تأكيد',
        onPress: () => {
          void (async () => {
            setError('');
            setActionLoading(true);
            try {
              // Location is best-effort and never blocks the status change.
              if (action.reportLocation) {
                await reportCurrentLocation(id);
              }
              const updated = await updateDeliveryStatus(id, action.status);
              setDetails((prev) =>
                prev ? { ...prev, delivery: updated } : prev,
              );
            } catch (caughtError) {
              setError(
                getErrorMessage(caughtError, 'تعذر تحديث الحالة. حاول مرة أخرى.'),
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
        <LoadingView label="جاري تحميل التفاصيل…" />
      </Screen>
    );
  }

  if (!details) {
    return (
      <Screen>
        <View style={styles.center}>
          {error ? <ErrorMessage message={error} /> : null}
          <SecondaryButton label="رجوع" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const { delivery, order, restaurant } = details;
  const action = NEXT_ACTION[delivery.status];
  const currentIndex = STATUS_ORDER.indexOf(delivery.status);
  const address = [order.delivery_street, order.delivery_area, order.delivery_city]
    .filter(Boolean)
    .join('، ');
  const restaurantAddress = [restaurant.street, restaurant.area, restaurant.city]
    .filter(Boolean)
    .join('، ');
  const timelineTime: Partial<Record<DeliveryStatus, string | null>> = {
    assigned: delivery.assigned_at,
    picked_up: delivery.picked_up_at,
    delivered: delivery.delivered_at,
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.back, { color: Brand.primary }]}>‹ رجوع</Text>
        </TouchableOpacity>

        <View style={styles.head}>
          <Text style={[styles.title, { color: theme.text }]}>
            طلب #{order.id.slice(0, 8)}
          </Text>
          <StatusBadge status={delivery.status} />
        </View>

        {error ? <ErrorMessage message={error} /> : null}

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>حالة التوصيل</Text>
          {TIMELINE.map((step, index) => {
            const done =
              delivery.status === 'delivered'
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
                    {step.label}
                  </Text>
                  {time ? (
                    <Text style={[styles.timelineTime, { color: theme.textSecondary }]}>
                      {formatDateTime(time)}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
          {delivery.status === 'cancelled' ? (
            <Text style={[styles.cancelledNote, { color: Brand.danger }]}>
              تم إلغاء هذا الطلب.
            </Text>
          ) : null}
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>المطعم</Text>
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
          <Text style={[styles.sectionTitle, { color: theme.text }]}>عنوان التوصيل</Text>
          <Text style={[styles.line, { color: theme.text }]}>{address}</Text>
          {order.delivery_building_number ? (
            <Text style={[styles.line, { color: theme.textSecondary }]}>
              عمارة {order.delivery_building_number}
            </Text>
          ) : null}
          <TouchableOpacity
            onPress={() => void Linking.openURL(`tel:${order.delivery_phone}`)}>
            <Text style={[styles.phone, { color: Brand.primary }]}>
              هاتف العميل: {order.delivery_phone}
            </Text>
          </TouchableOpacity>
          {order.note ? (
            <Text style={[styles.line, { color: theme.textSecondary }]}>
              ملاحظة: {order.note}
            </Text>
          ) : null}
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>الطلب</Text>
          {order.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <Text style={[styles.itemQty, { color: theme.text }]}>
                {item.quantity} ×
              </Text>
              <Text style={[styles.itemName, { color: theme.text }]}>
                {item.product_name}
              </Text>
              <Text style={[styles.itemPrice, { color: theme.text }]}>
                {formatPrice(item.line_total)}
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={[styles.line, { color: theme.textSecondary }]}>المجموع الفرعي</Text>
            <Text style={[styles.line, { color: theme.text }]}>
              {formatPrice(order.subtotal)}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={[styles.line, { color: theme.textSecondary }]}>رسوم التوصيل</Text>
            <Text style={[styles.line, { color: theme.text }]}>
              {formatPrice(order.delivery_fee)}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: theme.text }]}>الإجمالي</Text>
            <Text style={[styles.totalLabel, { color: theme.text }]}>
              {formatPrice(order.total)}
            </Text>
          </View>
          <Text style={[styles.cod, { color: Brand.primary }]}>
            {order.payment_method === 'cash_on_delivery'
              ? 'الدفع عند الاستلام (كاش)'
              : `طريقة الدفع: ${order.payment_method ?? '—'}`}
          </Text>
        </Card>

        {action ? (
          <PrimaryButton
            label={actionLoading ? 'جاري التحديث…' : action.label}
            onPress={() => runAction(action)}
            disabled={actionLoading}
          />
        ) : delivery.status === 'delivered' ? (
          <View style={styles.doneBox}>
            <Text style={[styles.doneText, { color: Brand.success }]}>
              تم توصيل هذا الطلب بنجاح.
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
  back: { fontSize: 16, fontWeight: '800', marginBottom: 8, textAlign: 'right' },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: { fontSize: 24, fontWeight: '900', textAlign: 'right' },
  sectionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10, textAlign: 'right' },
  line: { fontSize: 15, textAlign: 'right', lineHeight: 22 },
  phone: { fontSize: 16, fontWeight: '800', marginTop: 8, textAlign: 'right' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  timelineDot: { width: 14, height: 14, borderRadius: 7 },
  timelineText: { flex: 1 },
  timelineLabel: { fontSize: 15, fontWeight: '700', textAlign: 'right' },
  timelineTime: { fontSize: 12, textAlign: 'right' },
  cancelledNote: { fontSize: 15, fontWeight: '700', marginTop: 8, textAlign: 'right' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  itemQty: { fontSize: 15, fontWeight: '800' },
  itemName: { flex: 1, fontSize: 15, textAlign: 'right' },
  itemPrice: { fontSize: 15, fontWeight: '700' },
  divider: { height: 1, backgroundColor: '#D8CFC2', marginVertical: 10 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  totalLabel: { fontSize: 17, fontWeight: '800' },
  cod: { fontSize: 15, fontWeight: '800', marginTop: 10, textAlign: 'right' },
  doneBox: { alignItems: 'center', paddingVertical: 12 },
  doneText: { fontSize: 16, fontWeight: '800' },
});
