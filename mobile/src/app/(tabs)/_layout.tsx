import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';

const TABS: { name: string; title: string; icon: IconName; iconActive: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'grid-outline', iconActive: 'grid' },
  { name: 'assistant', title: 'Assistant', icon: 'sparkles-outline', iconActive: 'sparkles' },
  { name: 'inventory', title: 'Inventory', icon: 'cube-outline', iconActive: 'cube' },
  { name: 'studio', title: 'AI Studio', icon: 'color-wand-outline', iconActive: 'color-wand' },
  { name: 'profile', title: 'Profile', icon: 'person-circle-outline', iconActive: 'person-circle' },
];

export default function TabsLayout() {
  const { c } = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  if (!user) return <Redirect href="/(auth)/welcome" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.faint,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: c.surface,
          borderTopColor: c.border,
          height: 64 + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom + 6,
        },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ focused, color }) =>
              t.name === 'assistant' ? (
                <LinearGradient
                  colors={focused ? c.gradient : [c.surface2, c.surface2]}
                  style={{ width: 40, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name={focused ? t.iconActive : t.icon} size={20} color={focused ? "#fff" : (color as string)} />
                </LinearGradient>
              ) : (
                <View style={{ height: 30, justifyContent: 'center' }}>
                  <Ionicons name={focused ? t.iconActive : t.icon} size={23} color={color as string} />
                </View>
              ),
          }}
        />
      ))}
    </Tabs>
  );
}
