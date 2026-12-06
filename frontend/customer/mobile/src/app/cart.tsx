import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Card,
  EmptyState,
  InlineAction,
  InlineMessage,
  LoadingState,
  PageScroll,
  PrimaryButton,
  ScreenFrame,
  SectionTitle,
} from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { apiRequest, getErrorMessage, getErrorStatus } from '@/lib/api';

type CartItem = {
  id: string;
  product_id: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

type Cart = {
  restaurant_name: string;
  items: CartItem[];
  subtotal: number;
};

export default function CartScreen() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [error, setError] = useState('');
  const theme = useTheme();

  const loadCart = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setCart(await apiRequest<Cart>('/api/cart'));
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        setError('Please log in to continue.');
      } else if (getErrorStatus(caughtError) === 404) {
        setCart(null);
      } else {
        setError(getErrorMessage(caughtError, 'Your cart could not be loaded. Please try again.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadCart();
  }, [loadCart]));

  const changeQuantity = async (item: CartItem, change: -1 | 1) => {
    const quantity = item.quantity + change;
    if (quantity < 1) return;
    setBusyItem(item.id);
    setError('');
    try {
      setCart(await apiRequest<Cart>(`/api/cart/items/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      }));
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        setError('Please log in to continue.');
      } else {
        setError(getErrorMessage(caughtError, 'The quantity could not be updated.'));
      }
    } finally {
      setBusyItem(null);
    }
  };

  const removeItem = async (itemId: string) => {
    setBusyItem(itemId);
    setError('');
    try {
      await apiRequest<void>(`/api/cart/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
      setCart((current) => {
        if (!current) return current;
        const items = current.items.filter((item) => item.id !== itemId);
        return { ...current, items, subtotal: items.reduce((sum, item) => sum + item.line_total, 0) };
      });
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        setError('Please log in to continue.');
      } else {
        setError(getErrorMessage(caughtError, 'This item could not be removed.'));
      }
    } finally {
      setBusyItem(null);
    }
  };

  const formatter = new Intl.NumberFormat('en', { style: 'currency', currency: 'EGP' });

  return (
    <ScreenFrame>
      <PageScroll>
        <SectionTitle title="Your cart" />
        {loading ? <LoadingState label="Loading your cart…" /> : null}
        {error ? (
          <View style={styles.errorContent}>
            <InlineMessage>{error}</InlineMessage>
            {error === 'Please log in to continue.' ? (
              <>
                <PrimaryButton label="Log in" onPress={() => router.push('/login')} />
                <View style={styles.authPrompt}>
                  <Text style={[styles.authPromptText, { color: theme.textSecondary }]}>Don’t have an account?</Text>
                  <InlineAction href="/signup">Sign up</InlineAction>
                </View>
              </>
            ) : null}
          </View>
        ) : null}
        {!loading && !error && !cart?.items.length ? (
          <EmptyState
            icon="🛒"
            title="Your cart is empty."
            action={<PrimaryButton label="Browse restaurants" onPress={() => router.push('/restaurants')} />}
          />
        ) : null}
        {!loading && !error && cart?.items.length ? (
          <>
            <Text style={[styles.restaurantName, { color: theme.text, textAlign: 'left' }]}>{cart.restaurant_name}</Text>
            {cart.items.map((item) => (
              <Card key={item.id} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemName, { color: theme.text, textAlign: 'left' }]}>{item.product_name}</Text>
                    <Text style={[styles.unitPrice, { color: theme.textSecondary, textAlign: 'left' }]}>{formatter.format(item.unit_price)}</Text>
                  </View>
                  <Text style={styles.lineTotal}>{formatter.format(item.line_total)}</Text>
                </View>
                <View style={styles.itemActions}>
                  <View style={styles.quantityControl}>
                    <QuantityButton label="−" disabled={item.quantity <= 1 || busyItem !== null} onPress={() => void changeQuantity(item, -1)} />
                    <Text style={[styles.quantity, { color: theme.text }]}>{item.quantity}</Text>
                    <QuantityButton label="+" disabled={busyItem !== null} onPress={() => void changeQuantity(item, 1)} />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyItem !== null}
                    onPress={() => void removeItem(item.id)}
                    style={({ pressed }) => [styles.removeButton, pressed && styles.pressed]}
                  >
                    <Text style={styles.removeText}>✕</Text>
                  </Pressable>
                </View>
              </Card>
            ))}
            <Card style={styles.summary}>
              <Text style={[styles.summaryTitle, { color: theme.text, textAlign: 'left' }]}>Order summary</Text>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Subtotal</Text>
                <Text style={styles.lineTotal}>{formatter.format(cart.subtotal)}</Text>
              </View>
            </Card>
          </>
        ) : null}
      </PageScroll>
    </ScreenFrame>
  );
}

function QuantityButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.quantityButton, { backgroundColor: theme.background }, disabled && styles.disabled]}>
      <Text style={[styles.quantityButtonText, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  errorContent: { gap: 12 },
  authPrompt: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  authPromptText: { fontSize: 13 },
  restaurantName: { fontSize: 17, fontWeight: '900' },
  itemCard: { gap: 15 },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  itemInfo: { flex: 1, gap: 5 },
  itemName: { fontSize: 15, fontWeight: '800' },
  unitPrice: { fontSize: 12 },
  lineTotal: { color: Brand.primary, fontWeight: '900', fontSize: 14 },
  itemActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quantityControl: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quantityButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  quantityButtonText: { fontWeight: '900', fontSize: 18 },
  quantity: { minWidth: 18, textAlign: 'center', fontWeight: '800' },
  removeButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C52C2C12' },
  removeText: { color: Brand.danger, fontWeight: '900' },
  summary: { gap: 14 },
  summaryTitle: { fontSize: 17, fontWeight: '900' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: `${Brand.primary}30`, paddingTop: 13 },
  summaryLabel: { fontWeight: '700' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.65 },
});
