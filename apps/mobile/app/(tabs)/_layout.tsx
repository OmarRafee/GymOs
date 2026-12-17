import { Tabs } from 'expo-router';

export default function TabLayout() {
  return <Tabs screenOptions={{
    headerShown: false,
    tabBarStyle: { display: 'none' },
    swipeEnabled: false,
    animation: 'fade',
  }}>
    <Tabs.Screen name="index" options={{ title: 'Home' }} />
    <Tabs.Screen name="membership" options={{ title: 'Membership' }} />
    <Tabs.Screen name="classes" options={{ title: 'Classes' }} />
    <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
    <Tabs.Screen name="card" options={{ title: 'Digital card' }} />
    <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    <Tabs.Screen name="admin" options={{ title: 'Admin' }} />
  </Tabs>;
}
