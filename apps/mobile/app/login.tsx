import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Action, Field, Message, Page, Title, colors, ui } from '@/lib/ui';

type AccountMode = 'signin' | 'signup';

export default function Login() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<AccountMode>(params.mode === 'signup' ? 'signup' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (params.mode === 'signup') setMode('signup');
  }, [params.mode]);

  function showError(message: string) {
    setError(true);
    setNotice(message);
  }

  async function submit() {
    if (!supabase) { showError('GymOS is missing its Supabase connection. Check apps/mobile/.env.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { showError('Enter a valid email address.'); return; }
    if (password.length < 8) { showError('Password must be at least 8 characters.'); return; }
    if (mode === 'signup' && !name.trim()) { showError('Enter your name to create your account.'); return; }

    setBusy(true); setError(false); setNotice('');
    const credentials = { email: email.trim().toLowerCase(), password };
    const result = mode === 'signin'
      ? await supabase.auth.signInWithPassword(credentials)
      : await supabase.auth.signUp({
          ...credentials,
          options: { data: { full_name: name.trim() } },
        });
    setBusy(false);

    if (result.error) { showError(result.error.message); return; }
    if (!result.data.session) {
      showError('Email confirmation is still enabled in Supabase. Turn it off in Authentication → Providers → Email to use accounts without verification.');
      return;
    }
    router.replace('/(tabs)');
  }

  function switchMode(next: AccountMode) {
    setMode(next); setNotice(''); setError(false);
  }

  return <Page><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.top}>
      <View style={styles.logo}><Text style={styles.logoText}>G</Text></View>
      <Text style={styles.brand}>gym<Text style={styles.brandOS}>OS</Text></Text>
      <Text style={styles.tagline}>YOUR CLUB. YOUR PROGRESS.</Text>
    </View>

    <View style={styles.panel}>
      <Title eyebrow="MEMBER ACCOUNT">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</Title>
      <Text style={ui.muted}>{mode === 'signin' ? 'Sign in with your email and password.' : 'Create your GymOS account with your email.'}</Text>

      <View style={styles.modeSwitch}>
        <Pressable onPress={() => switchMode('signin')} style={[styles.modeOption, mode === 'signin' && styles.modeSelected]}>
          <Text style={[styles.modeText, mode === 'signin' && styles.modeTextSelected]}>Sign in</Text>
        </Pressable>
        <Pressable onPress={() => switchMode('signup')} style={[styles.modeOption, mode === 'signup' && styles.modeSelected]}>
          <Text style={[styles.modeText, mode === 'signup' && styles.modeTextSelected]}>Create account</Text>
        </Pressable>
      </View>

      {mode === 'signup' ? <Field label="Your name" value={name} onChangeText={setName} placeholder="Name shown in your profile" /> : null}
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="you@example.com" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" />
      <Action title={busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'} onPress={() => void submit()} disabled={busy} />

      {notice ? <Message error={error}>{notice}</Message> : null}
      <Text style={styles.secureNote}>🔒  Secure sign-in powered by GymOS</Text>
    </View>

    <View style={styles.footer}>
      <Text style={ui.muted}>By continuing, you agree to your club’s membership terms.</Text>
      <Text style={styles.staffLine}>Need help? Contact your gym’s front desk.</Text>
    </View>
  </KeyboardAvoidingView></Page>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'center', gap: 14 },
  top: { alignItems: 'center', gap: 5, paddingTop: 8, paddingBottom: 4 },
  logo: { width: 45, height: 45, borderRadius: 16, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', shadowColor: colors.accent, shadowOpacity: 0.16, shadowRadius: 14, elevation: 3 },
  logoText: { color: colors.ink, fontSize: 25, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 23, fontWeight: '900', letterSpacing: -1 },
  brandOS: { color: colors.accent },
  tagline: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.6 },
  panel: { gap: 14, borderRadius: 25, padding: 20, backgroundColor: 'rgba(255,255,255,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.96)', shadowColor: '#355643', shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
  modeSwitch: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: 'rgba(56,94,64,0.10)', gap: 4 },
  modeOption: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 11 },
  modeSelected: { backgroundColor: colors.lime },
  modeText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  modeTextSelected: { color: colors.ink, fontWeight: '900' },
  secureNote: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 1 },
  footer: { alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 5 },
  staffLine: { color: colors.muted, fontSize: 11 },
});
