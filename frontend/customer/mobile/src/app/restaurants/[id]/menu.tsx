import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Card,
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

type Product = {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  image_url?: string | null;
  is_available: boolean;
};

type MenuCategory = {
  id: string;
  name: string;
  description?: string | null;
  products?: Product[];
};

type Restaurant = { name: string };

export default function RestaurantMenuScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyProduct, setBusyProduct] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const theme = useTheme();

  const loadMenu = useCallback(async () => {
    if (!id) return;
    try {
      const [restaurantData, menuData] = await Promise.all([
        apiRequest<Restaurant>(`/api/restaurants/${encodeURIComponent(id)}`),
        apiRequest<MenuCategory[]>(`/api/restaurants/${encodeURIComponent(id)}/menu`),
      ]);
      setRestaurant(restaurantData);
      setMenu(menuData);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'The menu could not be loaded. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => {
    void loadMenu();
  }, [loadMenu]));

  const addToCart = async (productId: string) => {
    setBusyProduct(productId);
    setActionError('');
    try {
      await apiRequest('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ product_id: productId, quantity: 1 }),
      });
    } catch (caughtError) {
      if (getErrorStatus(caughtError) === 401) {
        router.replace('/login');
      } else {
        setActionError(getErrorMessage(caughtError, 'This product could not be added to your cart.'));
      }
    } finally {
      setBusyProduct(null);
    }
  };

  const formatter = new Intl.NumberFormat('en', { style: 'currency', currency: 'EGP' });
  const productsExist = menu.some((category) => category.products?.some((product) => product.is_available));

  return (
    <ScreenFrame>
      <PageScroll>
        <SectionTitle
          eyebrow="Menu"
          title={restaurant?.name ?? 'Menu'}
          description="Choose a dish from this restaurant."
        />
        {loading ? <LoadingState label="Loading menu…" /> : null}
        {error ? <InlineMessage>{error}</InlineMessage> : null}
        {!loading && !error && !productsExist ? <Card><Text style={[styles.empty, { color: theme.textSecondary }]}>This restaurant has no available products right now.</Text></Card> : null}
        {actionError ? <InlineMessage>{actionError}</InlineMessage> : null}
        {!loading && !error ? menu.map((category) => {
          const products = category.products?.filter((product) => product.is_available) ?? [];
          if (!products.length) return null;
          return (
            <View key={category.id} style={styles.categorySection}>
              <Text style={[styles.categoryName, { color: theme.text, textAlign: 'left' }]}>{category.name}</Text>
              {category.description ? <Text style={[styles.categoryDescription, { color: theme.textSecondary, textAlign: 'left' }]}>{category.description}</Text> : null}
              {products.map((product) => (
                <Card key={product.id} style={styles.productCard}>
                  {product.image_url ? (
                    <Image source={{ uri: product.image_url }} style={styles.productImage} />
                  ) : (
                    <View style={[styles.productImage, styles.imageFallback]}><Text style={styles.foodIcon}>🍽️</Text></View>
                  )}
                  <View style={styles.productDetails}>
                    <Text style={[styles.productName, { color: theme.text, textAlign: 'left' }]}>{product.name}</Text>
                    {product.description ? <Text style={[styles.productDescription, { color: theme.textSecondary, textAlign: 'left' }]}>{product.description}</Text> : null}
                    <Text style={[styles.price, { textAlign: 'left' }]}>{formatter.format(product.price)}</Text>
                    <PrimaryButton
                      label={busyProduct === product.id ? 'Adding…' : 'Add to cart'}
                      disabled={busyProduct !== null}
                      icon="+"
                      onPress={() => void addToCart(product.id)}
                      style={styles.addButton}
                    />
                  </View>
                </Card>
              ))}
            </View>
          );
        }) : null}
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹ All restaurants</Text>
        </Pressable>
      </PageScroll>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  categorySection: { gap: 12 },
  categoryName: { fontSize: 21, fontWeight: '900' },
  categoryDescription: { fontSize: 13, lineHeight: 20 },
  productCard: { flexDirection: 'row', gap: 13, padding: 12 },
  productImage: { width: 92, height: 92, borderRadius: 16 },
  imageFallback: { backgroundColor: '#FBE2D8', alignItems: 'center', justifyContent: 'center' },
  foodIcon: { fontSize: 30 },
  productDetails: { flex: 1, gap: 7 },
  productName: { fontSize: 15, fontWeight: '900' },
  productDescription: { fontSize: 12, lineHeight: 18 },
  price: { color: Brand.primary, fontWeight: '900', fontSize: 14 },
  addButton: { minHeight: 40, alignSelf: 'flex-start', borderRadius: 13, paddingHorizontal: 13 },
  empty: { textAlign: 'center', lineHeight: 24 },
  backButton: { alignSelf: 'flex-start', paddingVertical: 8 },
  backText: { color: Brand.primary, fontWeight: '800' },
});
