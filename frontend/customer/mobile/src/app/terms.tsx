import { StyleSheet, Text } from 'react-native';

import { Card, PageScroll, ScreenFrame, SectionTitle } from '@/components/customer-shell';
import { useTheme } from '@/hooks/use-theme';

const sections = [
  {
    title: 'Use of the platform',
    text: 'Sator may only be used to legally request or provide food delivery services. You must not engage in activity that harms users, restaurants, or the platform.',
  },
  {
    title: 'Orders and delivery',
    text: 'Order details, delivery times, and availability depend on restaurant information at the time of confirmation. Orders may be changed or cancelled according to restaurant and delivery status policies.',
  },
  {
    title: 'Accounts and information',
    text: 'Users are responsible for keeping account details secure and for providing accurate information. Notify Sator immediately if you suspect unauthorized account use.',
  },
  {
    title: 'Payments and fees',
    text: 'The product cost, delivery fee, and applicable taxes are displayed before order confirmation. Charges are processed using the selected payment method after the restaurant accepts the order.',
  },
  {
    title: 'Limitation of liability',
    text: 'Sator works to keep information accurate and the service available, but cannot guarantee that the platform will be free from interruption or error at all times.',
  },
];

export default function TermsScreen() {
  const theme = useTheme();
  return (
    <ScreenFrame showTabs={false}>
      <PageScroll>
        <SectionTitle title="Terms and Conditions" />
        {sections.map(({ title, text }) => (
          <Card key={title} style={styles.card}>
            <Text style={[styles.heading, { color: theme.text, textAlign: 'left' }]}>{title}</Text>
            <Text style={[styles.body, { color: theme.textSecondary, textAlign: 'left' }]}>{text}</Text>
          </Card>
        ))}
      </PageScroll>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  card: { gap: 9 },
  heading: { fontSize: 16, fontWeight: '900' },
  body: { fontSize: 13, lineHeight: 22 },
});
