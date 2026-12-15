import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Action, Card, Field, Message, Page, Title, ui } from '@/lib/ui';

export default function LinkMember() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(''); const [message, setMessage] = useState('');
  const [error, setError] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { if (params.code) setCode(String(params.code).toUpperCase()); }, [params.code]);
  async function link() {
    if (!supabase) { setError(true); setMessage('Set the Supabase app environment first.'); return; }
    if (!code.trim()) { setError(true); setMessage('Enter the one-time code from the gym.'); return; }
    setBusy(true); setMessage(''); setError(false);
    const { error: linkError } = await supabase.rpc('link_member_with_code', { p_code: code.trim().toUpperCase() });
    setBusy(false); setError(Boolean(linkError));
    setMessage(linkError?.message ?? 'Your gym membership is linked. Return to Home to see your gym data.');
    if (!linkError) router.replace('/(tabs)');
  }
  return <Page safeTop><View style={{ gap: 14 }}>
    <Title eyebrow="ACCOUNT LINKING">Connect your gym</Title>
    <Text style={ui.muted}>Use a one-time code created by gym staff. It expires after 15 minutes and can only be used once.</Text>
    <Card><Text style={ui.strong}>Where to get a test code</Text><Text style={ui.muted}>Ask the gym owner or receptionist to open the local admin dashboard, choose Members, and press Generate code beside your demo member. Sign in with the same email in GymOS, paste the code below, then tap Link membership.</Text></Card>
    {message ? <Message error={error}>{message}</Message> : null}
    <Field label="One-time gym code" value={code} onChangeText={setCode} placeholder="Paste code from the gym" />
    <Action title={busy ? 'Linking…' : 'Link membership'} onPress={() => void link()} disabled={busy} />
  </View></Page>;
}
