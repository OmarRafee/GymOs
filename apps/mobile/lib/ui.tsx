import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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

export function Page({ children, safeTop = false }: { children: React.ReactNode; safeTop?: boolean }) {
  return <SafeAreaView edges={safeTop ? ['top', 'left', 'right'] : []} style={styles.page}>
    <View pointerEvents="none" style={styles.ambientTop} />
    <View pointerEvents="none" style={styles.ambientLeft} />
    <View pointerEvents="none" style={styles.ambientBottom} />
    <View style={styles.content}>{children}</View>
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
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  strong: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  stat: { color: colors.ink, fontSize: 24, fontWeight: '800' },
  label: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: 18, paddingTop: 10, overflow: 'hidden' },
  content: { flex: 1, zIndex: 1 },
  ambientTop: { position: 'absolute', top: -160, right: -90, width: 340, height: 340, borderRadius: 170, backgroundColor: '#d6eacb', opacity: 0.78 },
  ambientLeft: { position: 'absolute', top: '38%', left: -180, width: 300, height: 300, borderRadius: 150, backgroundColor: '#dce9f0', opacity: 0.72 },
  ambientBottom: { position: 'absolute', bottom: -190, right: -90, width: 340, height: 340, borderRadius: 170, backgroundColor: '#e9e8cc', opacity: 0.68 },
  title: { gap: 5, marginTop: 8, marginBottom: 4 },
  eyebrow: { fontSize: 10, letterSpacing: 1.7, color: colors.accent, fontWeight: '900' },
  titleText: { color: colors.ink, fontSize: 28, lineHeight: 35, fontWeight: '900', letterSpacing: -0.6 },
  card: { backgroundColor: colors.glass, borderWidth: 1, borderColor: 'rgba(255,255,255,0.84)', borderRadius: 22, padding: 17, gap: 11, shadowColor: '#355643', shadowOpacity: 0.09, shadowRadius: 20, shadowOffset: { width: 0, height: 9 }, elevation: 4 },
  darkCard: { backgroundColor: 'rgba(225,239,225,0.78)', borderColor: 'rgba(178,207,179,0.8)' },
  action: { minHeight: 48, borderRadius: 15, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  actionText: { color: '#101820', fontSize: 13, fontWeight: '900', letterSpacing: 0.2 },
  secondary: { backgroundColor: 'rgba(255,255,255,0.56)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.90)' },
  secondaryText: { color: colors.ink },
  disabled: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.9 },
  field: { gap: 7 },
  label: { fontSize: 11, color: colors.muted, fontWeight: '800' },
  input: { height: 50, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: '#bdcec2', paddingHorizontal: 15, fontSize: 14, color: colors.ink },
  message: { padding: 13, borderRadius: 15, backgroundColor: '#eaf4e6', color: '#315b37', fontSize: 11, lineHeight: 17, overflow: 'hidden' },
  error: { backgroundColor: '#fcecea', color: '#982e26' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: 'rgba(255,255,255,0.78)', minHeight: 110, borderRadius: 16 },
  loadingText: { color: colors.muted, fontSize: 12 },
});
