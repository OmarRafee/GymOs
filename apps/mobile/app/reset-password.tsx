import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { Action, Message, Page, Title, colors, ui } from '@/lib/ui';

export default function ResetPassword() {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('Open the secure password-reset link from your email.');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    async function handleUrl(url: string | null) {
      if (!url || !url.startsWith('gymos://reset-password')) return;
      const hash = url.split('#')[1] ?? '';
      const query = url.split('?')[1]?.split('#')[0] ?? '';
      const params = new URLSearchParams(hash || query);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      const type = params.get('type');
      if (!accessToken || !refreshToken || type !== 'recovery' || !supabase) {
        if (active) { setError(true); setNotice('This reset link is invalid or expired. Ask the gym admin to send a new one.'); }
        return;
      }
      const { error: sessionError } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (active) {
        setError(Boolean(sessionError));
        setNotice(sessionError ? 'This reset link is invalid or expired. Ask the gym admin to send a new one.' : 'Verified. Choose a new password below.');
        setReady(!sessionError);
      }
    }
    Linking.getInitialURL().then(url => { void handleUrl(url); });
    const subscription = Linking.addEventListener('url', event => { void handleUrl(event.url); });
    return () => { active = false; subscription.remove(); };
  }, []);

  async function savePassword() {
    if (!supabase || !ready) return;
    if (password.length < 8) { setError(true); setNotice('Use at least 8 characters for your new password.'); return; }
    if (password !== confirm) { setError(true); setNotice('The passwords do not match.'); return; }
    setBusy(true); setError(false);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) { setError(true); setNotice(updateError.message); return; }
    await supabase.auth.signOut();
    setReady(false);
    setNotice('Your password has been changed. Sign in again using the verification code sent to your email or phone to securely reconnect your GymOS membership.');
    setTimeout(() => router.replace('/login'), 1800);
  }

  return <Page><View style={styles.container}>
    <Title eyebrow="ACCOUNT SECURITY">Reset password</Title>
    <Text style={ui.muted}>Use the secure link sent by your gym admin. GymOS never shows your new password to staff.</Text>
    {ready ? <>
      <View style={styles.field}><Text style={styles.label}>New password</Text><TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" placeholder="At least 8 characters" placeholderTextColor="#718398" /></View>
      <View style={styles.field}><Text style={styles.label}>Confirm new password</Text><TextInput style={styles.input} value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" placeholder="Enter it again" placeholderTextColor="#718398" /></View>
      <Action title={busy ? 'Updating…' : 'Save new password'} onPress={() => void savePassword()} disabled={busy} />
    </> : null}
    <Message error={error}>{notice}</Message>
    <Text style={styles.note}>For security, the reset link can only be used once and expires. If it has expired, ask the admin to send another email.</Text>
  </View></Page>;
}

const styles = StyleSheet.create({
  container: { gap: 16, justifyContent: 'center', flex: 1 },
  field: { gap: 7 },
  label: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  input: { height: 50, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: '#bdcec2', paddingHorizontal: 15, fontSize: 14, color: colors.ink },
  note: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
