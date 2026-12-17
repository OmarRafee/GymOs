import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Message, Page, Title, ui } from '@/lib/ui';

export default function LinkMember() {
  const { session, loading } = useSession();
  const [message, setMessage] = useState('Checking your verified account details…');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function linkAutomatically() {
    if (!supabase || !session) return;
    setBusy(true); setError(false); setMessage('Matching your verified email or phone to your gym membership…');
    const { data, error: linkError } = await supabase.functions.invoke('auto-link-member-account', { body: {} });
    setBusy(false);
    if (linkError || data?.error || !data?.linked) {
      setError(true);
      setMessage(data?.error === 'RECENT_CONTACT_OTP_REQUIRED'
        ? 'For security, this session needs a fresh verification. Sign out, then sign in again with the code sent to your email or phone.'
        : 'We could not find one active gym membership matching your verified email or phone. Make sure the gym has saved the same contact details on your member record, then try again.');
      return;
    }
    setMessage('Your gym membership is connected. Opening your account…');
    router.replace('/(tabs)');
  }

  useEffect(() => {
    if (loading) return;
    if (!session) { router.replace('/login'); return; }
    void linkAutomatically();
  }, [loading, session?.user.id]);

  return <Page safeTop><View style={{ gap: 14 }}>
    <Title eyebrow="AUTOMATIC ACCOUNT LINKING">Connect your gym</Title>
    <Text style={ui.muted}>GymOS securely matches the verified email or phone on your account with the contact details saved by your gym. Staff do not need to generate or share a linking code.</Text>
    <Message error={error}>{message}</Message>
    {error ? <Action title={busy ? 'Checking…' : 'Try again'} onPress={() => void linkAutomatically()} disabled={busy || loading || !session} /> : null}
  </View></Page>;
}
