import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export const colors = {
  ink: '#17251d',
  muted: '#53665c',
  line: '#d8e4dc',
  canvas: '#f1f6f2',
  lime: '#b8df70',
  deep: '#1b3325',
  white: '#ffffff',
  glass: 'rgba(255,255,255,0.70)',
  accent: '#47774d',
  mint: '#287bb5',
};

const menuItems = [
  { label: 'Home', detail: 'Your gym overview', href: '/(tabs)' },
  { label: 'Membership', detail: 'Plan, status and history', href: '/(tabs)/membership' },
  { label: 'Classes', detail: 'Browse and book sessions', href: '/(tabs)/classes' },
  { label: 'Progress', detail: 'Attendance and workouts', href: '/(tabs)/progress' },
  { label: 'Digital membership card', detail: 'Your QR pass', href: '/(tabs)/card' },
  { label: 'InBody', detail: 'Body measurements', href: '/inbody' },
  { label: 'My goals', detail: 'Training targets', href: '/goals' },
  { label: 'Announcements', detail: 'News from your gym', href: '/announcements' },
  { label: 'Guest history', detail: 'Your invited guests', href: '/guest-history' },
  { label: 'Feedback', detail: 'Contact the gym team', href: '/feedback' },
  { label: 'Profile', detail: 'Account and sign out', href: '/(tabs)/profile' },
  { label: 'Owner dashboard', detail: 'Manage your gym', href: '/(tabs)/admin' },
] as const;

export function Page({ children, safeTop = false }: { children: React.ReactNode; safeTop?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { session } = useSession();
  const [isOwner, setIsOwner] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    let active = true;
    async function checkOwner() {
      if (!supabase || !session) { setIsOwner(false); return; }
      const { data } = await supabase.from('organization_users').select('role')
        .eq('user_id', session.user.id).eq('status', 'active').eq('role', 'owner').limit(1);
      if (active) setIsOwner(Boolean(data?.length));
    }
    void checkOwner();
    return () => { active = false; };
  }, [session?.user.id]);

  function navigate(href: string) {
    setMenuOpen(false);
    if (pathname !== href) router.push(href as never);
  }

  return <SafeAreaView edges={safeTop ? ['top', 'left', 'right'] : []} style={styles.page}>
    <View pointerEvents="none" style={styles.ambientTop} />
    <View pointerEvents="none" style={styles.ambientLeft} />
    <View pointerEvents="none" style={styles.ambientBottom} />
    <View style={styles.content}>
      {session ? <View style={styles.navbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open navigation menu" onPress={() => setMenuOpen(true)} hitSlop={10} style={({ pressed }) => [styles.menuButton, pressed && { opacity: 0.65 }]}>
          <View style={styles.burgerLine} /><View style={styles.burgerLine} /><View style={[styles.burgerLine, { width: 15 }]} />
        </Pressable>
      </View> : null}
      {children}
    </View>
    <Modal visible={Boolean(session) && menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
      <View style={styles.modalRoot}>
        <Pressable accessibilityLabel="Close navigation menu" style={styles.scrim} onPress={() => setMenuOpen(false)} />
        <View style={styles.drawer}>
          <View style={styles.drawerHeader}>
            <View><Text style={styles.drawerEyebrow}>YOUR GYM COMPANION</Text><Text style={styles.drawerTitle}>GymOS</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => setMenuOpen(false)} style={styles.closeButton}><Text style={styles.closeText}>×</Text></Pressable>
          </View>
          {menuItems.filter(item => item.href !== '/(tabs)/admin' || isOwner).map(item => {
            const active = pathname === item.href || (item.href === '/(tabs)' && pathname === '/');
            return <Pressable key={item.href} onPress={() => navigate(item.href)} style={({ pressed }) => [styles.menuItem, active && styles.menuItemActive, pressed && { opacity: 0.65 }]}>
              <View style={{ flex: 1, gap: 3 }}><Text style={[styles.menuLabel, active && styles.menuLabelActive]}>{item.label}</Text><Text style={styles.menuDetail}>{item.detail}</Text></View>
              <Text style={styles.menuArrow}>›</Text>
            </Pressable>;
          })}
          <Text style={styles.drawerFooter}>TRAIN WITH PURPOSE</Text>
        </View>
      </View>
    </Modal>
  </SafeAreaView>;
}

export function Title({ eyebrow, children }: { eyebrow?: string; children: React.ReactNode }) {
  return <View style={styles.title}>
    {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
    <Text style={styles.titleText}>{children}</Text>
  </View>;
}

export function Card({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return <View style={[styles.card, dark && styles.darkCard]}>{children}</View>;
}

export function Action({ title, onPress, secondary = false, disabled = false }: {
  title: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, secondary && styles.secondary, disabled && styles.disabled, pressed && !disabled && styles.pressed]}>
    <Text style={[styles.actionText, secondary && styles.secondaryText]}>{title}</Text>
  </Pressable>;
}

export function Field({ label, value, onChangeText, placeholder, secureTextEntry = false, keyboardType = 'default' }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string;
  secureTextEntry?: boolean; keyboardType?: 'default' | 'email-address' | 'number-pad';
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} style={styles.input} value={value} onChangeText={onChangeText}
      placeholder={placeholder} placeholderTextColor="#718398" secureTextEntry={secureTextEntry}
      autoCapitalize={secureTextEntry || keyboardType === 'email-address' ? 'none' : 'sentences'} keyboardType={keyboardType} />
  </View>;
}

export function Message({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <Text style={[styles.message, error && styles.error]}>{children}</Text>;
}

export function Loading() {
  return <View style={styles.loading}><ActivityIndicator color={colors.lime} /><Text style={styles.loadingText}>Loading GymOS…</Text></View>;
}

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minWidth: 0 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  strong: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  stat: { color: colors.ink, fontSize: 24, fontWeight: '800' },
  label: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 14, paddingTop: 5, overflow: 'hidden' },
  content: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', minWidth: 0, zIndex: 1 },
  navbar: { height: 42, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 2, marginBottom: 3 },
  menuButton: { width: 43, height: 39, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center', gap: 4 },
  burgerLine: { width: 20, height: 2.5, borderRadius: 2, backgroundColor: colors.deep },
  modalRoot: { flex: 1, flexDirection: 'row', backgroundColor: 'transparent' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,25,17,0.42)' },
  drawer: { width: '82%', maxWidth: 350, height: '100%', backgroundColor: '#f5f8f3', paddingTop: 58, paddingHorizontal: 20, paddingBottom: 24, borderTopRightRadius: 26, borderBottomRightRadius: 26, gap: 7 },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 18, marginBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  drawerEyebrow: { color: colors.accent, fontSize: 9, fontWeight: '900', letterSpacing: 1.6 },
  drawerTitle: { color: colors.deep, fontSize: 28, fontWeight: '900', letterSpacing: -0.8, marginTop: 3 },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#e7eee5', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: colors.deep, fontSize: 25, lineHeight: 28 },
  menuItem: { minHeight: 54, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuItemActive: { backgroundColor: '#e5efdf' },
  menuLabel: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  menuLabelActive: { color: colors.accent },
  menuDetail: { color: colors.muted, fontSize: 10 },
  menuArrow: { color: '#91a096', fontSize: 24 },
  drawerFooter: { marginTop: 'auto', color: '#809086', fontSize: 9, fontWeight: '900', letterSpacing: 1.6, textAlign: 'center' },
  ambientTop: { position: 'absolute', top: -160, right: -90, width: 340, height: 340, borderRadius: 170, backgroundColor: '#d6eacb', opacity: 0.78 },
  ambientLeft: { position: 'absolute', top: '38%', left: -180, width: 300, height: 300, borderRadius: 150, backgroundColor: '#dce9f0', opacity: 0.72 },
  ambientBottom: { position: 'absolute', bottom: -190, right: -90, width: 340, height: 340, borderRadius: 170, backgroundColor: '#e9e8cc', opacity: 0.68 },
  title: { gap: 5, marginTop: 8, marginBottom: 4 },
  eyebrow: { fontSize: 10, letterSpacing: 1.7, color: colors.accent, fontWeight: '900' },
  titleText: { color: colors.ink, fontSize: 28, lineHeight: 35, fontWeight: '900', letterSpacing: -0.6 },
  card: { backgroundColor: colors.glass, borderWidth: 1, borderColor: 'rgba(255,255,255,0.84)', borderRadius: 22, padding: 17, gap: 11, shadowColor: '#355643', shadowOpacity: 0.09, shadowRadius: 20, shadowOffset: { width: 0, height: 9 }, elevation: 4, minWidth: 0 },
  darkCard: { backgroundColor: 'rgba(225,239,225,0.78)', borderColor: 'rgba(178,207,179,0.8)' },
  action: { minHeight: 48, borderRadius: 15, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  actionText: { color: '#101820', fontSize: 13, fontWeight: '900', letterSpacing: 0.2 },
  secondary: { backgroundColor: 'rgba(255,255,255,0.56)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.90)' },
  secondaryText: { color: colors.ink },
  disabled: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.9 },
  field: { gap: 7 },
  label: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  input: { height: 50, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: '#bdcec2', paddingHorizontal: 15, fontSize: 14, color: colors.ink },
  message: { padding: 13, borderRadius: 15, backgroundColor: '#eaf4e6', color: '#315b37', fontSize: 11, lineHeight: 17, overflow: 'hidden' },
  error: { backgroundColor: '#fcecea', color: '#982e26' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.78)', minHeight: 110, borderRadius: 16 },
  loadingText: { color: colors.muted, fontSize: 12 },
});
