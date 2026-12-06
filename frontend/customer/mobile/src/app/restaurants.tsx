import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { Card, InlineMessage, LoadingState, PageScroll, ScreenFrame, SectionTitle } from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { apiRequest, getErrorMessage } from '@/lib/api';
import { useTheme } from '@/hooks/use-theme';

const categories = [
  { key: 'burgers', name: 'Burgers', icon: 'fastfood', aliases: ['burger'] },
  { key: 'pizza', name: 'Pizza', icon: 'local-pizza', aliases: ['pizza'] },
  { key: 'pasta', name: 'Pasta', icon: 'restaurant', aliases: ['pasta'] },
  { key: 'grills', name: 'Grills', icon: 'outdoor-grill', aliases: ['grills'] },
  { key: 'seafood', name: 'Seafood', icon: 'set-meal', aliases: ['seafood'] },
  { key: 'desserts', name: 'Desserts', icon: 'icecream', aliases: ['desserts'] },
] as const;

type Restaurant = {
  id: string;
  name: string;
  description?: string | null;
  logo_url?: string | null;
  cover_image_url?: string | null;
  is_open: boolean;
  city: string;
  area: string;
  categories?: { name: string }[];
};

type RestaurantResponse = { items: Restaurant[] };

export default function RestaurantsScreen() {
  const { category: categoryParam } = useLocalSearchParams<{ category?: string }>();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const theme = useTheme();
  const selectedCategory = typeof categoryParam === 'string' ? categoryParam : undefined;

  const loadRestaurants = useCallback(async () => {
    try {
      const response = await apiRequest<RestaurantResponse>('/api/restaurants?all=true');
      setRestaurants(response.items);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, 'Restaurants could not be loaded. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void loadRestaurants();
  }, [loadRestaurants]));

  const filteredRestaurants = useMemo(() => {
    const category = categories.find((item) => item.key === selectedCategory);
    if (!category) return restaurants;
    return restaurants.filter((restaurant) =>
      restaurant.categories?.some(({ name }) =>
        category.aliases.some((alias) => alias === name.trim().toLowerCase()),
      ),
    );
  }, [restaurants, selectedCategory]);
  const categoryTitle = categories.find((item) => item.key === selectedCategory)?.name;

  return (
    <ScreenFrame>
      <PageScroll>
        <SectionTitle eyebrow="Find your next favorite" title="Restaurants" description="Choose a category and discover restaurants near you." />
        <View style={styles.chips}>
          <CategoryChip label="All" selected={!selectedCategory} onPress={() => router.replace('/restaurants')} />
          {categories.map(({ key, icon, name }) => (
            <CategoryChip
              key={key}
              label={name}
              icon={icon}
              selected={selectedCategory === key}
              onPress={() => router.replace({ pathname: '/restaurants', params: { category: key } })}
            />
          ))}
        </View>
        <Text style={[styles.resultTitle, { color: theme.text, textAlign: 'left' }]}>
          {categoryTitle ?? 'All restaurants'}
        </Text>
        {loading ? <LoadingState label="Loading restaurants…" /> : null}
        {error ? <InlineMessage>{error}</InlineMessage> : null}
        {!loading && !error && filteredRestaurants.length === 0 ? (
          <Card><Text style={[styles.emptyText, { color: theme.textSecondary }]}>No restaurants are currently available in this category.</Text></Card>
        ) : null}
        {!loading && !error ? filteredRestaurants.map((restaurant) => (
          <Pressable
            key={restaurant.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/restaurants/[id]/menu', params: { id: restaurant.id } })}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Card style={styles.restaurantCard}>
              {restaurant.cover_image_url ? (
                <Image source={{ uri: restaurant.cover_image_url }} style={styles.cover} />
              ) : (
                <View style={[styles.cover, styles.coverFallback]}>
                  <Text style={styles.coverIcon}>🍽️</Text>
                </View>
              )}
              <View style={styles.restaurantInfo}>
                {restaurant.logo_url ? (
                  <Image source={{ uri: restaurant.logo_url }} style={styles.logo} />
                ) : (
                  <View style={[styles.logo, styles.logoFallback]}><Text style={styles.logoIcon}>🍴</Text></View>
                )}
                <View style={styles.restaurantDetails}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.restaurantName, { color: theme.text, textAlign: 'left' }]}>{restaurant.name}</Text>
                    <Text style={[styles.openBadge, { color: restaurant.is_open ? Brand.success : Brand.danger }]}>{restaurant.is_open ? 'Open now' : 'Closed'}</Text>
                  </View>
                  <Text style={[styles.location, { color: theme.textSecondary, textAlign: 'left' }]}>{[restaurant.area, restaurant.city].filter(Boolean).join(', ')}</Text>
                  <Text numberOfLines={2} style={[styles.description, { color: theme.textSecondary, textAlign: 'left' }]}>{restaurant.description || 'No description is available.'}</Text>
                </View>
              </View>
            </Card>
          </Pressable>
        )) : null}
      </PageScroll>
    </ScreenFrame>
  );
}

function CategoryChip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon?: (typeof categories)[number]['icon'];
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? Brand.primary : theme.backgroundElement, borderColor: selected ? Brand.primary : `${Brand.primary}25` }]}
    >
      <View style={styles.chipContent}>
        {icon ? <MaterialIcons name={icon} size={16} color={selected ? '#FFFFFF' : theme.text} /> : null}
        <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : theme.text }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 22, paddingVertical: 9, paddingHorizontal: 13 },
  chipContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipText: { fontSize: 12, fontWeight: '800' },
  resultTitle: { fontSize: 19, fontWeight: '900', marginTop: 6 },
  restaurantCard: { padding: 0, overflow: 'hidden' },
  cover: { width: '100%', height: 150 },
  coverFallback: { backgroundColor: '#F7E5D7', alignItems: 'center', justifyContent: 'center' },
  coverIcon: { fontSize: 48 },
  restaurantInfo: { flexDirection: 'row', padding: 15, gap: 13, alignItems: 'center' },
  logo: { width: 58, height: 58, borderRadius: 17 },
  logoFallback: { backgroundColor: '#FBE2D8', alignItems: 'center', justifyContent: 'center' },
  logoIcon: { fontSize: 25 },
  restaurantDetails: { flex: 1, gap: 5 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  restaurantName: { flex: 1, fontSize: 16, fontWeight: '900' },
  openBadge: { fontSize: 11, fontWeight: '800' },
  location: { fontSize: 11, fontWeight: '700' },
  description: { fontSize: 12, lineHeight: 19 },
  emptyText: { textAlign: 'center', lineHeight: 24 },
  pressed: { opacity: 0.8 },
});
