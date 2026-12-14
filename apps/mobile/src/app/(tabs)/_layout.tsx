import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, softShadow } from '@/theme/tokens';

type IconName = React.ComponentProps<typeof Feather>['name'];
function icon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue | null; size: number }) {
    return <Feather name={name} color={typeof color === 'string' ? color : undefined} size={size - 2} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { colors, scheme } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentInk,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopWidth: 0, ...softShadow(colors, scheme, 2) },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('sunrise') }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="sleep" options={{ title: 'Sleep', tabBarIcon: icon('moon') }} />
      <Tabs.Screen name="routines" options={{ title: 'Routines', tabBarIcon: icon('list') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
