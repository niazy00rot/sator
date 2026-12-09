import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { ScreenFrame, PageScroll, SectionTitle, PrimaryButton } from '@/components/customer-shell';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const restaurantCategories = [
  { key: 'burgers', name: 'Burgers', icon: 'fastfood' },
  { key: 'pizza', name: 'Pizza', icon: 'local-pizza' },
  { key: 'paste', name: 'Pasta', icon: 'restaurant' },
  { key: 'grills', name: 'Grills', icon: 'outdoor-grill' },
  { key: 'seafood', name: 'Seafood', icon: 'set-meal' },
  { key: 'desserts', name: 'Desserts', icon: 'icecream' },
] as const;

export default function HomeScreen() {
  const [address, setAddress] = useState('');
  const theme = useTheme();
  const textAlign = 'left' as const;

  const openRestaurants = (category?: string) => {
    router.push(category ? { pathname: '/restaurants', params: { category } } : '/restaurants');
  };

  return (
    <ScreenFrame>
      <PageScroll>
        <Image
          accessibilityLabel="Sator"
          resizeMode="contain"
          source={require('@/assets/images/logo.png')}
          style={styles.logo}
        />
        <View style={[styles.hero, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.heroTitle, { color: theme.text, textAlign }]}>
            Your favorite food{' '}
            <Text style={styles.heroAccent}>delivered to your door</Text>
          </Text>
          <Text style={[styles.heroDescription, { color: theme.textSecondary, textAlign }]}>
            Discover the best restaurants near you, order your meal in minutes, and follow it all the way to your door.
          </Text>
          <View style={[styles.addressCard, { backgroundColor: theme.background }]}>
            <Text style={styles.locationIcon}>⌖</Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder="Enter your address or area"
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel="Delivery address"
              returnKeyType="search"
              onSubmitEditing={() => openRestaurants()}
              style={[styles.addressInput, { color: theme.text, textAlign }]}
            />
          </View>
          <PrimaryButton label="Find food" icon="⌕" onPress={() => openRestaurants()} />
        </View>

        <SectionTitle
          eyebrow="Explore our menu"
          title="Browse by category"
          description="Pick what you’re craving and explore delicious options from nearby restaurants."
        />
        <View style={styles.categoryGrid}>
          {restaurantCategories.map(({ key, name, icon }) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              onPress={() => openRestaurants(key)}
              style={({ pressed }) => [
                styles.categoryCard,
                { backgroundColor: theme.backgroundElement, borderColor: `${Brand.primary}18` },
                pressed && styles.pressed,
              ]}
            >
              <MaterialIcons name={icon} size={35} color={Brand.primary} />
              <Text style={[styles.categoryName, { color: theme.text, textAlign }]}>{name}</Text>
            </Pressable>
          ))}
        </View>
      </PageScroll>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: 16,
    padding: 22,
    borderRadius: 28,
    overflow: 'hidden',
  },
  logo: {
    width: 190,
    height: 52,
    alignSelf: 'center',
  },
  heroTitle: {
    fontSize: 34,
    lineHeight: 43,
    fontWeight: '900',
  },
  heroAccent: {
    color: Brand.primary,
  },
  heroDescription: {
    fontSize: 14,
    lineHeight: 23,
  },
  addressCard: {
    minHeight: 54,
    paddingHorizontal: 13,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${Brand.primary}25`,
  },
  locationIcon: {
    fontSize: 22,
    fontWeight: '800',
    color: Brand.primary,
  },
  addressInput: {
    flex: 1,
    minHeight: 50,
    fontSize: 13,
  },
  benefits: {
    flexDirection: 'row',
    gap: 22,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  benefitIcon: {
    color: Brand.primary,
    fontSize: 16,
    fontWeight: '900',
  },
  benefitText: {
    fontSize: 12,
    fontWeight: '700',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  categoryCard: {
    width: '48%',
    minHeight: 126,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    padding: 14,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: '900',
  },
  pressed: {
    opacity: 0.75,
  },
});
