import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Action, Field, Message, Page, Title, colors, ui } from '@/lib/ui';

type Method = 'email' | 'whatsapp';
type AccountMode = 'signin' | 'signup';

const whatsappEnabled = process.env.EXPO_PUBLIC_WHATSAPP_AUTH_ENABLED === 'true';

export default function Login() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<AccountMode>(params.mode === 'signup' ? 'signup' : 'signin');
  const [method, setMethod] = useState<Method>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);
  const autoVerifying = useRef(false);

  useEffect(() => {
    if (params.mode === 'signup') setMode('signup');
  }, [params.mode]);

  function showError(message: string) {
    setError(true);
    setNotice(message);
  }

  async function sendCode() {
    if (!supabase) { showError('GymOS is missing its Supabase connection. Recheck apps/mobile/.env.'); return; }
    if (method === 'whatsapp' && !whatsappEnabled) {
      showError('WhatsApp sign-in is not enabled for this GymOS project yet. Use email, or configure Twilio WhatsApp in Supabase Auth.');
      return;
    }
    if (method === 'whatsapp' && !/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
      showError('Enter your phone number with its country code, for example +201001234567.');
      return;
    }
    if (method === 'email' && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      showError('Enter a valid email address.');
      return;
    }
    if (mode === 'signup' && !name.trim()) { showError('Enter your name to create your account.'); return; }

    setBusy(true); setError(false); setNotice('');
    const options = method === 'whatsapp'
      ? {
          shouldCreateUser: mode === 'signup',
          data: mode === 'signup' ? { full_name: name.trim() } : undefined,
          channel: 'whatsapp' as const,
        }
      : {
          shouldCreateUser: mode === 'signup',
          data: mode === 'signup' ? { full_name: name.trim() } : undefined,
        };
    const result = method === 'email'
      ? await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options })
      : await supabase.auth.signInWithOtp({ phone: phone.trim(), options });
    setBusy(false);
    if (result.error) { showError(result.error.message); return; }

    setCode('');
    setCodeSent(true);
    setError(false);
    setNotice(method === 'email' ? `We sent a sign-in code to ${email.trim().toLowerCase()}.` : `We sent a WhatsApp code to ${phone.trim()}.`);
  }

  async function verifyCode(value = code) {
    if (!supabase || busy || autoVerifying.current) return;
    const token = value.trim();
    if (token.length !== 6) { showError('Enter the 6-digit code.'); return; }

    autoVerifying.current = true;
    setBusy(true); setError(false); setNotice('Verifying your code…');
    const result = method === 'email'
      ? await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: 'email' })
      : await supabase.auth.verifyOtp({ phone: phone.trim(), token, type: 'sms' });
    autoVerifying.current = false;
    setBusy(false);
    if (result.error) { showError(result.error.message); return; }

    setError(false);
    setNotice('You’re signed in. Opening GymOS…');
    router.replace('/(tabs)');
  }

  function switchMode(next: AccountMode) {
    setMode(next); setCodeSent(false); setCode(''); setNotice(''); setError(false);
  }

  const selectedEmail = method === 'email';

  return <Page><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={styles.top}>
      <View style={styles.logo}><Text style={styles.logoText}>G</Text></View>
      <Text style={styles.brand}>gym<Text style={styles.brandOS}>OS</Text></Text>
      <Text style={styles.tagline}>YOUR CLUB. YOUR PROGRESS.</Text>
    </View>

    <View style={styles.panel}>
      <Title eyebrow="MEMBER ACCOUNT">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</Title>
      <Text style={ui.muted}>{mode === 'signin' ? 'Sign in securely with a one-time code.' : 'Create your GymOS login in a few steps.'}</Text>

      <View style={styles.modeSwitch}>
        <Pressable onPress={() => switchMode('signin')} style={[styles.modeOption, mode === 'signin' && styles.modeSelected]}>
          <Text style={[styles.modeText, mode === 'signin' && styles.modeTextSelected]}>Sign in</Text>
        </Pressable>
        <Pressable onPress={() => switchMode('signup')} style={[styles.modeOption, mode === 'signup' && styles.modeSelected]}>
          <Text style={[styles.modeText, mode === 'signup' && styles.modeTextSelected]}>Create account</Text>
        </Pressable>
      </View>

      {!codeSent ? <>
        <View style={styles.methodRow}>
          <Pressable onPress={() => { setMethod('email'); setNotice(''); setError(false); }} style={[styles.methodButton, selectedEmail && styles.methodSelected]}>
            <Text style={[styles.methodTitle, selectedEmail && styles.methodTitleSelected]}>✉  Email</Text>
            <Text style={styles.methodDetail}>One-time code</Text>
          </Pressable>
          <Pressable onPress={() => { setMethod('whatsapp'); setNotice(''); setError(false); }} style={[styles.methodButton, !selectedEmail && styles.methodSelected, !whatsappEnabled && styles.methodUnavailable]}>
            <Text style={[styles.methodTitle, !selectedEmail && styles.methodTitleSelected]}>◉  WhatsApp</Text>
            <Text style={styles.methodDetail}>{whatsappEnabled ? 'One-time code' : 'Setup required'}</Text>
          </Pressable>
        </View>

        {!whatsappEnabled && method === 'whatsapp'
          ? <Message>WhatsApp codes need a Twilio WhatsApp provider connected to Supabase Auth. Email is ready to use now.</Message>
          : null}

        {mode === 'signup' ? <Field label="Your name" value={name} onChangeText={setName} placeholder="Name shown in your profile" /> : null}
        {method === 'email'
          ? <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="you@example.com" />
          : <Field label="Phone number" value={phone} onChangeText={setPhone} keyboardType="default" placeholder="+20 100 123 4567" />}

        <Action title={busy ? 'Sending code…' : method === 'email' ? 'Email me a code' : 'Send WhatsApp code'}
          onPress={() => void sendCode()} disabled={busy || (method === 'whatsapp' && !whatsappEnabled)} />
      </> : <>
        <View style={styles.codeIntro}>
          <View style={styles.codeIcon}><Text style={styles.codeIconText}>{selectedEmail ? '✉' : '◉'}</Text></View>
          <Text style={styles.codeTitle}>Check your {selectedEmail ? 'email' : 'WhatsApp'}</Text>
          <Text style={styles.codeDetail}>{selectedEmail ? email.trim().toLowerCase() : phone.trim()}</Text>
        </View>
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>6-digit verification code</Text>
          <TextInput
            accessibilityLabel="6-digit verification code"
            value={code}
            onChangeText={value => {
              const digits = value.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              setError(false);
              if (digits.length === 6) void verifyCode(digits);
            }}
            keyboardType="number-pad"
            returnKeyType="done"
            onSubmitEditing={() => void verifyCode()}
            maxLength={6}
            autoFocus
            style={styles.codeInput}
            placeholder="000000"
            placeholderTextColor="#a6b4aa"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
          />
        </View>
        <Action title={busy ? 'Verifying…' : 'Verify & open GymOS'} onPress={() => void verifyCode()} disabled={busy} />
        <Pressable onPress={() => { setCodeSent(false); setNotice(''); setError(false); }} disabled={busy} style={styles.resendButton}>
          <Text style={styles.resendText}>Use a different {selectedEmail ? 'email' : 'phone number'}</Text>
        </Pressable>
        <Pressable onPress={() => void sendCode()} disabled={busy} style={styles.resendButton}>
          <Text style={styles.resendText}>Send a new code</Text>
        </Pressable>
      </>}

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
  logoText: { color: colors.deep, fontSize: 25, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 23, fontWeight: '900', letterSpacing: -1 },
  brandOS: { color: colors.accent },
  tagline: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.6 },
  panel: { gap: 14, borderRadius: 25, padding: 20, backgroundColor: 'rgba(255,255,255,0.66)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.92)', shadowColor: '#244331', shadowOpacity: 0.1, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 5 },
  modeSwitch: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: 'rgba(38,64,47,0.06)', gap: 4 },
  modeOption: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 11 },
  modeSelected: { backgroundColor: 'rgba(255,255,255,0.92)', shadowColor: '#193022', shadowOpacity: 0.08, shadowRadius: 7, elevation: 1 },
  modeText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  modeTextSelected: { color: colors.ink, fontWeight: '800' },
  methodRow: { flexDirection: 'row', gap: 9 },
  methodButton: { flex: 1, minHeight: 61, padding: 10, gap: 4, justifyContent: 'center', borderRadius: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.92)', backgroundColor: 'rgba(255,255,255,0.45)' },
  methodSelected: { borderColor: 'rgba(82,123,96,0.5)', backgroundColor: 'rgba(200,241,105,0.24)' },
  methodUnavailable: { opacity: 0.78 },
  methodTitle: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  methodTitleSelected: { color: colors.ink },
  methodDetail: { color: colors.muted, fontSize: 10, paddingLeft: 19 },
  field: { gap: 7 },
  fieldLabel: { color: '#58675e', fontSize: 11, fontWeight: '700' },
  codeIntro: { alignItems: 'center', gap: 5, paddingVertical: 3 },
  codeIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: 'rgba(200,241,105,0.42)', marginBottom: 3 },
  codeIconText: { color: colors.deep, fontSize: 19, fontWeight: '800' },
  codeTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  codeDetail: { color: colors.muted, fontSize: 11 },
  codeInput: { height: 56, borderRadius: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', backgroundColor: 'rgba(255,255,255,0.8)', color: colors.ink, textAlign: 'center', fontSize: 23, fontWeight: '800', letterSpacing: 9 },
  resendButton: { alignSelf: 'center', paddingVertical: 3 },
  resendText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  secureNote: { color: colors.muted, fontSize: 10, textAlign: 'center', marginTop: 1 },
  footer: { alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingBottom: 5 },
  staffLine: { color: colors.muted, fontSize: 11 },
});
