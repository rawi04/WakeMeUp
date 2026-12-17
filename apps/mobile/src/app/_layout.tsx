import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts, Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold } from '@expo-google-fonts/nunito';
import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { useRise } from '@/state/store';
import { useAutoSync } from '@/hooks/usePlanner';
import { configureNotifications } from '@/services/alarms';

void SplashScreen.preventAutoHideAsync();

function useNotificationRouting(ready: boolean) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !response) return;
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
  }, [ready, response]);
}

function RootStack() {
  const { colors, scheme } = useTheme();
  const hydrated = useRise((s) => s.hydrated);
  const onboarded = useRise((s) => s.onboarded);
  useAutoSync(hydrated && onboarded);
  useNotificationRouting(hydrated && onboarded);

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.accentInk,
          headerTitleStyle: { fontFamily: fonts.serif, fontSize: 19 },
          headerBackTitle: 'Back',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="plan/[date]" options={{ title: 'Wake-up plan' }} />
        <Stack.Screen name="briefing" options={{ title: 'Tomorrow', presentation: 'modal' }} />
        <Stack.Screen name="routine/[id]" options={{ title: 'Routine' }} />
        <Stack.Screen name="alarms" options={{ title: 'Alarms' }} />
        <Stack.Screen name="wake" options={{ title: 'Good morning', presentation: 'fullScreenModal' }} />
        <Stack.Screen name="settings/calendars" options={{ title: 'Calendars' }} />
        <Stack.Screen name="settings/privacy" options={{ title: 'Privacy & data' }} />
        <Stack.Screen name="settings/account" options={{ title: 'Account' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold });
  const hydrated = useRise((s) => s.hydrated);

  useEffect(() => {
    void configureNotifications().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (fontsLoaded && hydrated) void SplashScreen.hideAsync();
  }, [fontsLoaded, hydrated]);

  if (!fontsLoaded || !hydrated) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RootStack />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
