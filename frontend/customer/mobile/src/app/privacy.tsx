import { StyleSheet, Text } from 'react-native';

import { Card, PageScroll, ScreenFrame, SectionTitle } from '@/components/customer-shell';
import { useTheme } from '@/hooks/use-theme';

const sections = [
  {
    title: 'Information we collect',
    text: 'We collect account information, order details, and delivery information required to provide the service and improve the user experience.',
  },
  {
    title: 'How we use information',
    text: 'We use information to process orders, complete payment and delivery, communicate about your account or orders, and improve platform quality.',
  },
  {
    title: 'Information sharing',
    text: 'We share only the minimum required order information with restaurants, delivery drivers, and payment providers needed to deliver and improve the service.',
  },
  {
    title: 'Data security',
    text: 'We use administrative and technical safeguards to protect information from unauthorized access, use, disclosure, or misuse.',
  },
  {
    title: 'Your choices and rights',
    text: 'Subject to applicable law, you may request access to, correction of, or deletion of your information, and manage notification preferences from your account.',
  },
];

export default function PrivacyScreen() {
  const theme = useTheme();
  return (
    <ScreenFrame showTabs={false}>
      <PageScroll>
        <SectionTitle title="Privacy Policy" />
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
