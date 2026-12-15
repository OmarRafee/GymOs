import { useState } from 'react';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Action, Message, Page, Title, colors, ui } from '@/lib/ui';

type Step = 'email' | 'code';

export default function Login() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);

  function showError(message: string) {
    setError(true);
    setNotice(message);
  }

  async function sendCode(resend = false) {
    const cleanEmail = email.trim().toLowerCase();
    if (!supabase) { showError('GymOS is missing its Supabase connection. Check apps/mobile/.env.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) { showError('Enter a valid email address.'); return; }

    setBusy(true); setError(false); setNotice('');
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { shouldCreateUser: true },
    });
    setBusy(false);

    if (sendError) { showError(sendError.message); return; }
    setEmail(cleanEmail);
    setCode('');
    setStep('code');
    setNotice(resend ? 'A new code was sent to your email.' : 'Check your inbox for your 6-digit sign-in code.');
  }

  async function verifyCode() {
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\D/g, '');
    if (!supabase) { showError('GymOS is missing its Supabase connection. Check apps/mobile/.env.'); return; }
    if (cleanCode.length !== 6) { showError('Enter the 6-digit code from your email.'); return; }

    setBusy(true); setError(false); setNotice('');
    const { data, error: verifyError } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanCode,
      type: 'email',
    });
    setBusy(false);

    if (verifyError) { showError(verifyError.message); return; }
    if (!data.session) { showError('The code was accepted but no session was created. Request a new code and try again.'); return; }
    router.replace('/(tabs)');
  }

  function changeEmail() {
    setStep('email'); setCode(''); setNotice(''); setError(false);
  }

  return <Page><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.top}>
      <View style={styles.logo}><Text style={styles.logoText}>G</Text></View>
      <Text style={styles.brand}>gym<Text style={styles.brandOS}>OS</Text></Text>
      <Text style={styles.tagline}>YOUR CLUB. YOUR PROGRESS.</Text>
    </View>

    <View style={styles.panel}>
      <Title eyebrow="EMAIL SIGN-IN">{step === 'email' ? 'Sign in or join' : 'Check your email'}</Title>
      <Text style={ui.muted}>{step === 'email'
        ? 'Enter your email and we’ll send you a one-time code. New accounts are created after you verify it.'
        : `Enter the 6-digit code sent to ${email}.`}</Text>

      {step === 'email' ? <>
        <View style={uiField.container}>
          <Text style={uiField.label}>Email address</Text>
          <TextInput
            accessibilityLabel="Email address"
            style={uiField.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor="#718398"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            editable={!busy}
            returnKeyType="send"
            onSubmitEditing={() => void sendCode()}
          />
        </View>
        <Action title={busy ? 'Sending code…' : 'Send email code'} onPress={() => void sendCode()} disabled={busy} />
      </> : <>
        <View style={uiField.container}>
          <Text style={uiField.label}>6-digit code</Text>
          <TextInput
            accessibilityLabel="Email verification code"
            style={[uiField.input, styles.codeInput]}
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            placeholderTextColor="#9aa9a0"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            autoFocus
            editable={!busy}
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={() => void verifyCode()}
          />
        </View>
        <Action title={busy ? 'Checking code…' : 'Verify and continue'} onPress={() => void verifyCode()} disabled={busy} />
        <View style={styles.codeActions}>
          <Pressable disabled={busy} onPress={() => void sendCode(true)}><Text style={styles.link}>Resend code</Text></Pressable>
          <Pressable disabled={busy} onPress={changeEmail}><Text style={styles.link}>Change email</Text></Pressable>
        </View>
      </>}

      {notice ? <Message error={error}>{notice}</Message> : null}
      <Text style={styles.secureNote}>🔒  Your email code is used once to securely sign in.</Text>
    </View>

    <View style={styles.footer}>
      <Text style={ui.muted}>By continuing, you agree to your club’s membership terms.</Text>
      <Text style={styles.staffLine}>Need help? Contact your gym’s front desk.</Text>
    </View>
  </KeyboardAvoidingView></Page>;
}

const uiField = StyleSheet.create({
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
  codeInput: { fontSize: 24, fontWeight: '800', textAlign: 'center', letterSpacing: 8 },
  codeActions: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 3 },
  link: { color: colors.accent, fontSize: 12, fontWeight: '800', paddingVertical: 5 },
  secureNote: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 1 },
  footer: { alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 5 },
  staffLine: { color: colors.muted, fontSize: 11 },
});
