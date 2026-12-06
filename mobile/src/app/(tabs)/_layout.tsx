import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import { NavBar, TABS } from '@/components/NavBar';
import { useTheme } from '@/theme/ThemeProvider';
import { useAuth } from '@/auth/AuthProvider';

export default function TabsLayout() {
  const { theme } = useTheme();
  const { ready, signedIn } = useAuth();
  if (!ready) return null;
  if (!signedIn) return <Redirect href="/login" />;
  return (
    <Tabs>
      {/* minHeight 0 + overflow hidden keep each screen exactly screen-tall, so its ScrollView can scroll. */}
      <View style={{ flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: theme.bg }}>
        <TabSlot style={{ flex: 1, minHeight: 0 }} />
      </View>
      {/* Hidden list registers the routes; NavBar draws the visible bar. */}
      <TabList style={{ display: 'none' }}>
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} />
        ))}
      </TabList>
      <NavBar />
    </Tabs>
  );
}
