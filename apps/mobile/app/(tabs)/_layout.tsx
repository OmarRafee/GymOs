import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/lib/ui';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';

const icons: Record<string, string> = {
  index: '⌂',
  membership: '◫',
  classes: '▦',
  progress: '◷',
  card: '▣',
  profile: '◉',
  admin: '⚙',
};

export default function TabLayout() {
  const { session } = useSession();
  const insets = useSafeAreaInsets();
  const [isOwner, setIsOwner] = useState(false);
  useEffect(() => {
    let active = true;
    async function checkRole() {
      if (!supabase || !session) { setIsOwner(false); return; }
      const { data } = await supabase.from('organization_users').select('role')
        .eq('user_id', session.user.id).eq('status', 'active').eq('role', 'owner').limit(1);
      if (active) setIsOwner(Boolean(data?.length));
    }
    void checkRole();
    return () => { active = false; };
  }, [session?.user.id]);
  return <Tabs screenOptions={({ route }) => ({
    headerShown: false,
    tabBarActiveTintColor: colors.accent,
    tabBarInactiveTintColor: colors.muted,
    tabBarShowLabel: true,
    tabBarHideOnKeyboard: true,
    tabBarStyle: {
      position: 'relative',
      marginHorizontal: 12,
      marginTop: 8,
      marginBottom: Math.max(6, insets.bottom),
      height: 70 + Math.max(0, insets.bottom - 8),
      paddingTop: 5,
      paddingBottom: Math.max(5, insets.bottom - 4),
      borderTopWidth: 0,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.82)',
      borderRadius: 26,
      backgroundColor: 'rgba(255,255,255,0.28)',
      overflow: 'hidden',
      shadowColor: '#355643',
      shadowOpacity: 0.13,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 9 },
      elevation: 12,
    },
    tabBarBackground: () => <BlurView tint="light" intensity={84} style={StyleSheet.absoluteFill} />,
    tabBarItemStyle: { paddingVertical: 1 },
    tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 1 },
    tabBarIcon: ({ color, focused }) => <View style={{
      alignItems: 'center',
      justifyContent: 'center',
      width: 35,
      height: 31,
      borderRadius: 14,
      backgroundColor: focused ? 'rgba(71,119,77,0.12)' : 'transparent',
      borderWidth: focused ? 1 : 0,
      borderColor: 'rgba(71,119,77,0.20)',
    }}>
      <Text accessibilityElementsHidden style={{ color, fontSize: 21, lineHeight: 25, fontWeight: focused ? '800' : '600' }}>{icons[route.name]}</Text>
    </View>,
  })}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarAccessibilityLabel: 'Home' }} />
    <Tabs.Screen name="membership" options={{ title: 'Plan', tabBarAccessibilityLabel: 'My plan and history' }} />
    <Tabs.Screen name="classes" options={{ title: 'Classes', tabBarAccessibilityLabel: 'Classes' }} />
    <Tabs.Screen name="progress" options={{ title: 'Progress', tabBarAccessibilityLabel: 'Attendance calendar and workout progress' }} />
    <Tabs.Screen name="card" options={{ title: 'My QR', tabBarAccessibilityLabel: 'My membership QR code' }} />
    <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarAccessibilityLabel: 'Profile and account' }} />
    <Tabs.Screen name="admin" options={{ title: 'Admin', href: isOwner ? '/(tabs)/admin' : null, tabBarAccessibilityLabel: 'Gym owner administration' }} />
  </Tabs>;
}
