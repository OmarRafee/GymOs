import { useState } from 'react';
import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Action, Message, Page, Title, colors, ui } from '@/lib/ui';

type ContactKind = 'email' | 'phone';

export default function Login() {
  const [contact, setContact] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [passwordMode, setPasswordMode] = useState(false);
  const [step, setStep] = useState<'contact' | 'verify'>('contact');
  const [kind, setKind] = useState<ContactKind>('email');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);

  function showMessage(message: string, isError = true) {
    setNotice(message);
    setError(isError);
  }

  function detectKind(value: string): ContactKind | null {
    const clean = value.trim();
    if (clean.startsWith('+')) return /^\+[1-9]\d{7,14}$/.test(clean) ? 'phone' : null;
    return /^\S+@\S+\.\S+$/.test(clean) ? 'email' : null;
  }

  async function sendOtp() {
    if (!supabase) { showMessage('GymOS is missing its Supabase connection. Check apps/mobile/.env.'); return; }
    const clean = contact.trim().toLowerCase();
    const detected = detectKind(clean);
    if (!detected) { showMessage('Enter a valid email address or a phone number in international format, e.g. +2010XXXXXXXX.'); return; }

    setBusy(true); setNotice(''); setError(false); setKind(detected);
    const result = detected === 'email'
      ? await supabase.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true } })
      : await supabase.auth.signInWithOtp({ phone: clean, options: { shouldCreateUser: true } });
    setBusy(false);
    if (result.error) { showMessage(result.error.message); return; }
    setStep('verify');
    showMessage(detected === 'email'
      ? 'A verification code was sent to your email. Enter it below.'
      : 'A verification code was sent by SMS. Enter it below.', false);
  }

  async function verifyAndLink() {
    if (!supabase) { showMessage('GymOS is missing its Supabase connection.'); return; }
    const clean = contact.trim().toLowerCase();
    const token = otp.trim().replace(/\s/g, '');
    if (!/^\d{6,8}$/.test(token)) { showMessage('Enter the verification code you received.'); return; }

    setBusy(true); setNotice(''); setError(false);
    const verified = kind === 'email'
      ? await supabase.auth.verifyOtp({ email: clean, token, type: 'email' })
      : await supabase.auth.verifyOtp({ phone: clean, token, type: 'sms' });
    if (verified.error) {
      setBusy(false);
      showMessage(verified.error.message);
      return;
    }

    const linked = await supabase.functions.invoke('auto-link-member-account', { body: {} });
    setBusy(false);
    if (linked.error || linked.data?.error || !linked.data?.linked) {
      await supabase.auth.signOut();
      const code = linked.data?.error;
      const message = code === 'MEMBER_NOT_ACTIVE'
        ? 'Your gym membership is inactive. Please contact the front desk.'
        : code === 'MEMBER_OR_ACCOUNT_ALREADY_LINKED'
          ? 'This membership or account is already linked to another account. Contact the gym owner to resolve it.'
          : code === 'CONTACTS_MATCH_DIFFERENT_MEMBER_RECORDS'
            ? 'Your verified email and phone point to different member records. Ask the gym to correct the contact details.'
            : 'We verified your contact, but could not find one active gym member record with this email or phone. Check the contact saved by the gym.';
      showMessage(message);
      return;
    }

    router.replace('/(tabs)');
  }

  async function signInWithExistingPassword() {
    if (!supabase) { showMessage('GymOS is missing its Supabase connection.'); return; }
    const clean = contact.trim().toLowerCase();
    const detected = detectKind(clean);
    if (!detected || !password) { showMessage('Enter your registered email or phone and password.'); return; }
    setBusy(true); setNotice(''); setError(false);
    const result = detected === 'email'
      ? await supabase.auth.signInWithPassword({ email: clean, password })
      : await supabase.auth.signInWithPassword({ phone: clean, password });
    if (result.error) { setBusy(false); showMessage(result.error.message); return; }
    const linked = await supabase.functions.invoke('auto-link-member-account', { body: {} });
    setBusy(false);
    if (linked.error || linked.data?.error || !linked.data?.linked) {
      await supabase.auth.signOut();
      showMessage('Your account is signed in, but the verified contact does not match one active gym membership. Ask the front desk to check the email or phone on your member record.');
      return;
    }
    router.replace('/(tabs)');
  }

  function editContact() {
    setStep('contact'); setOtp(''); setPassword(''); setPasswordMode(false); setNotice(''); setError(false);
  }

  return <Page><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.top}>
      <View style={styles.logo}><Text style={styles.logoText}>G</Text></View>
      <Text style={styles.brand}>gym<Text style={styles.brandOS}>OS</Text></Text>
      <Text style={styles.tagline}>YOUR CLUB. YOUR PROGRESS.</Text>
    </View>

    <View style={styles.panel}>
      <Title eyebrow="SECURE MEMBER ACCESS">{step === 'contact' ? 'Welcome to GymOS' : 'Verify it’s you'}</Title>
      <Text style={ui.muted}>{step === 'contact'
        ? 'Use the same email or phone number registered with your gym. We will verify it and connect your membership automatically.'
        : `Enter the one-time verification code sent to ${contact.trim()}.`}</Text>

      {step === 'contact' ? <>
        <View style={field.container}>
          <Text style={field.label}>Email address or phone number</Text>
          <TextInput
            accessibilityLabel="Email address or phone number"
            style={field.input}
            value={contact}
            onChangeText={setContact}
            placeholder="you@example.com or +2010XXXXXXXX"
            placeholderTextColor="#718398"
            keyboardType={contact.trim().startsWith("+") ? "phone-pad" : "email-address"}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            autoComplete="email"
          />
        </View>
        {passwordMode ? <>
          <View style={field.container}>
            <Text style={field.label}>Existing password</Text>
            <TextInput accessibilityLabel="Existing password" style={field.input} value={password} onChangeText={setPassword} placeholder="Enter your password" placeholderTextColor="#718398" secureTextEntry editable={!busy} />
          </View>
          <Action title={busy ? 'Signing in…' : 'Sign in and connect'} onPress={() => void signInWithExistingPassword()} disabled={busy} />
          <Text onPress={() => { setPasswordMode(false); setPassword(''); setNotice(''); }} style={styles.link}>Use a verification code instead</Text>
        </> : <>
          <Action title={busy ? 'Sending code…' : 'Send verification code'} onPress={() => void sendOtp()} disabled={busy} />
          <Text onPress={() => { setPasswordMode(true); setNotice(''); }} style={styles.link}>Already have a password? Sign in with it</Text>
        </>}
      </> : <>
        <View style={field.container}>
          <Text style={field.label}>Verification code</Text>
          <TextInput
            accessibilityLabel="Verification code"
            style={field.input}
            value={otp}
            onChangeText={setOtp}
            placeholder="Enter 6-digit code"
            placeholderTextColor="#718398"
            keyboardType="number-pad"
            autoCapitalize="none"
            editable={!busy}
            maxLength={8}
          />
        </View>
        <Action title={busy ? 'Verifying…' : 'Verify and connect membership'} onPress={() => void verifyAndLink()} disabled={busy} />
        <Text onPress={editContact} style={styles.link}>Use a different email or phone</Text>
        <Text onPress={() => { setOtp(''); void sendOtp(); }} style={styles.link}>Resend verification code</Text>
      </>}

      {notice ? <Message error={error}>{notice}</Message> : null}
      <Text style={styles.secureNote}>🔒 Only a verified email or phone can claim a matching gym record. No staff linking code is needed.</Text>
    </View>

    <View style={styles.footer}>
      <Text style={ui.muted}>Your gym must have this email or phone saved on your membership.</Text>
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
  link: { color: colors.accent, fontSize: 12, fontWeight: '800', textAlign: 'center', paddingVertical: 4 },
  secureNote: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 1 },
  footer: { alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 5 },
  staffLine: { color: colors.muted, fontSize: 11 },
});
