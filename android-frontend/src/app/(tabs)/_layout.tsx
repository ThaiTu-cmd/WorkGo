import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, useColors } from '@/ui';
import { useT } from '@/i18n';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function tabIcon(activeName: IconName, inactiveName: IconName) {
  function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? activeName : inactiveName} color={color as string} size={size} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const t = useT();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 8);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 58 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
        },
        tabBarItemStyle: {
          paddingHorizontal: 0,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.semibold,
          fontSize: 11,
          lineHeight: 16,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.trang_chu'), tabBarIcon: tabIcon('home', 'home-outline') }} />
      <Tabs.Screen name="explore" options={{ title: t('tabs.kham_pha'), tabBarIcon: tabIcon('search', 'search-outline') }} />
      <Tabs.Screen name="orders" options={{ title: t('tabs.don_hang'), tabBarIcon: tabIcon('receipt', 'receipt-outline') }} />
      <Tabs.Screen name="account" options={{ title: t('tabs.tai_khoan'), tabBarIcon: tabIcon('person', 'person-outline') }} />
    </Tabs>
  );
}
