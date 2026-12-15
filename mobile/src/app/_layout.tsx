import { useEffect, useState } from 'react';
import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { useMe } from '@/api/hooks';
import { ping } from '@/api/client';
import { OfflineSync } from '@/offline/OfflineSync';

/** Applies the signed-in user's saved theme and accent. */
function ThemeSync() {
  const { signedIn } = useAuth();
  const { data: me } = useMe(signedIn);
  const { setPalette, setModeSetting } = useTheme();
  useEffect(() => {
    if (!me) return;
    setPalette(me.accent);
    setModeSetting(me.theme);
  }, [me, setPalette, setModeSetting]);
  return null;
}

function RootStack() {
  const { theme, mode } = useTheme();
  const { ready, signedIn } = useAuth();
  const segments = useSegments();

  // Any screen outside sign-in needs a login (the tabs layout checks too).
  useEffect(() => {
    if (ready && !signedIn && segments[0] !== '(auth)') router.replace('/login');
  }, [ready, signedIn, segments]);

  // Wake the (free, sleeping) server as soon as the app opens, so it's ready by the first tap.
  useEffect(() => {
    ping().catch(() => {});
  }, []);

  // Wait for the saved login before any screen asks the server for data.
  if (!ready) return null;

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ThemeSync />
      <OfflineSync />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="category/[id]" />
        <Stack.Screen name="categories" />
        <Stack.Screen name="category-edit" options={{ presentation: 'modal' }} />
        <Stack.Screen name="entry/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="profile" />
        <Stack.Screen name="import" />
        <Stack.Screen name="review" />
        <Stack.Screen name="ask" />
        <Stack.Screen name="habit/[id]" />
        <Stack.Screen name="habit-edit" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemeProvider>
            <RootStack />
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
