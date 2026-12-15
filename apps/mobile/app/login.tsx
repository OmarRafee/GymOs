import { useState } from 'react';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Action, Message, Page, Title, colors, ui } from '@/lib/ui';

type Mode = 'signIn' | 'signUp';

export default function Login() {
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);

  function showMessage(message: string, isError = true) {
    setNotice(message);
    setError(isError);
  }

  async function submit() {
    const cleanEmail = email.trim().toLowerCase();
    if (!supabase) { showMessage('GymOS is missing its Supabase connection. Check apps/mobile/.env.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) { showMessage('Enter a valid email address.'); return; }
    if (!password) { showMessage('Enter your password.'); return; }
    if (mode === 'signUp' && password.length < 6) { showMessage('Use a password with at least 6 characters.'); return; }

    setBusy(true);
    setNotice('');
    setError(false);

    const result = mode === 'signIn'
      ? await supabase.auth.signInWithPassword({ email: cleanEmail, password })
      : await supabase.auth.signUp({ email: cleanEmail, password });

    setBusy(false);
    if (result.error) { showMessage(result.error.message); return; }

    if (mode === 'signUp' && !result.data.session) {
      showMessage('Account created. Check your email for a confirmation link, then sign in.', false);
      setMode('signIn');
      setPassword('');
      return;
    }

    router.replace('/(tabs)');
  }

  function changeMode() {
    setMode(mode === 'signIn' ? 'signUp' : 'signIn');
    setNotice('');
    setError(false);
  }

  return <Page><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.top}>
      <View style={styles.logo}><Text style={styles.logoText}>G</Text></View>
      <Text style={styles.brand}>gym<Text style={styles.brandOS}>OS</Text></Text>
      <Text style={styles.tagline}>YOUR CLUB. YOUR PROGRESS.</Text>
    </View>

    <View style={styles.panel}>
      <Title eyebrow="MEMBER ACCOUNT">{mode === 'signIn' ? 'Welcome back' : 'Create your account'}</Title>
      <Text style={ui.muted}>{mode === 'signIn'
        ? 'Sign in with the email and password for your GymOS account.'
        : 'Create an account with your email and a password.'}</Text>

      <View style={field.container}>
        <Text style={field.label}>Email address</Text>
        <TextInput
          accessibilityLabel="Email address"
          style={field.input}
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor="#718398"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          editable={!busy}
          returnKeyType="next"
        />
      </View>

      <View style={field.container}>
        <Text style={field.label}>Password</Text>
        <TextInput
          accessibilityLabel="Password"
          style={field.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Enter your password"
          placeholderTextColor="#718398"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
          editable={!busy}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
      </View>

      <Action
        title={busy ? 'Please wait…' : mode === 'signIn' ? 'Sign in' : 'Create account'}
        onPress={() => void submit()}
        disabled={busy}
      />

      <View style={styles.modeRow}>
        <Text style={ui.muted}>{mode === 'signIn' ? 'New to this gym?' : 'Already have an account?'}</Text>
        <Pressable disabled={busy} onPress={changeMode} accessibilityRole="button">
          <Text style={styles.link}>{mode === 'signIn' ? 'Create account' : 'Sign in'}</Text>
        </Pressable>
      </View>

      {notice ? <Message error={error}>{notice}</Message> : null}
      <Text style={styles.secureNote}>🔒 Your password is securely managed by Supabase.</Text>
    </View>

    <View style={styles.footer}>
      <Text style={ui.muted}>By continuing, you agree to your club’s membership terms.</Text>
      <Text style={styles.staffLine}>Need help? Contact your gym’s front desk.</Text>
    </View>
  </KeyboardAvoidingView></Page>;
}

const field = StyleSheet.create({
  container: { gap: 7 },
  label: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  input: { height: 50, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: '#bdcec2', paddingHorizontal: 15, fontSize: 14, color: colors.ink },
});

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'center', gap: 14 },
  top: { alignItems: 'center', gap: 5, paddingTop: 8, paddingBottom: 4 },
  logo: { width: 45, height: 45, borderRadius: 16, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', shadowColor: colors.accent, shadowOpacity: 0.16, shadowRadius: 14, elevation: 3 },
  logoText: { color: colors.ink, fontSize: 25, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 23, fontWeight: '900', letterSpacing: -1 },
  brandOS: { color: colors.accent },
  tagline: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.6 },
  panel: { gap: 14, borderRadius: 25, padding: 20, backgroundColor: 'rgba(255,255,255,0.82)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.96)', shadowColor: '#355643', shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
  modeRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  link: { color: colors.accent, fontSize: 12, fontWeight: '800', paddingVertical: 5 },
  secureNote: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 1 },
  footer: { alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 5 },
  staffLine: { color: colors.muted, fontSize: 11 },
});
