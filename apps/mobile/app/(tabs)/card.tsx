import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type Member = { id: string; member_number: string; first_name: string; last_name: string; organization_id: string };
type PassMode = 'qr' | 'nfc' | 'both';

export default function DigitalCard() {
  const { session } = useSession();
  const [member, setMember] = useState<Member | null>(null);
  const [mode, setMode] = useState<PassMode>('qr');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase || !session) return;
      const { data: link } = await supabase.from('member_user_links').select('member_id')
        .eq('user_id', session.user.id).is('revoked_at', null).maybeSingle();
      if (!link) return;
      const { data: row } = await supabase.from('members')
        .select('id,member_number,first_name,last_name,organization_id').eq('id', link.member_id).maybeSingle();
      if (!active || !row) return;
      setMember(row);
      const { data: features } = await supabase.from('member_app_features')
        .select('member_pass_mode').eq('organization_id', row.organization_id).maybeSingle();
      if (!active) return;
      const selected = (features?.member_pass_mode ?? 'qr') as PassMode;
      setMode(selected);
    }
    void load();
    return () => { active = false; };
  }, [session?.user.id]);

  useEffect(() => {
    if (!member || mode === 'nfc') return;
    void refresh();
    const timer = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(timer);
  }, [member?.id, mode]);

  async function refresh() {
    if (!supabase) return;
    setError(''); setToken('');
    const result = await supabase.functions.invoke('member-qr');
    if (result.error) setError(result.error.message);
    else setToken(result.data?.qr ?? '');
  }

  return <Page safeTop>
    <Title eyebrow="YOUR DIGITAL CARD">Gym entry pass</Title>
    {error ? <Message error>{error}</Message> : null}
    <Card dark>
      <Text style={{ color: colors.accent, fontWeight: '800', letterSpacing: 1, fontSize: 10 }}>GYMOS · MEMBER PASS</Text>
      <Text style={{ color: colors.ink, fontSize: 21, fontWeight: '900' }}>{member ? `${member.first_name} ${member.last_name}` : 'Link your gym account'}</Text>
      <Text style={{ color: colors.muted, fontSize: 12 }}>{member ? `Member ${member.member_number}` : 'Link your membership to view your pass.'}</Text>
      <View style={{ height: 12 }} />
      {mode !== 'nfc' && token ? <View style={{ alignSelf: 'center', backgroundColor: '#fff', padding: 12, borderRadius: 12 }}><QRCode value={token} size={180} /></View> : null}
      {mode === 'nfc' ? <View style={{ minHeight: 170, justifyContent: 'center', gap: 8, padding: 18, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.62)' }}>
        <Text style={{ color: colors.ink, fontWeight: '900', fontSize: 17, textAlign: 'center' }}>NFC pass selected</Text>
        <Text style={{ color: colors.muted, textAlign: 'center', lineHeight: 19 }}>This gym uses an NFC reader. iPhone NFC pass support needs a compatible reader and an iOS development build; Expo Go cannot present an NFC pass.</Text>
        <Text style={{ color: colors.accent, fontWeight: '800', textAlign: 'center' }}>Member ID · {member?.member_number ?? '—'}</Text>
      </View> : null}
      {mode === 'both' ? <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 11 }}>QR works now. NFC needs a compatible reader and native development build.</Text> : mode === 'qr' ? <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 11 }}>One-time QR refreshes automatically and expires after use.</Text> : null}
    </Card>
    {mode !== 'nfc' && member ? <Action title={token ? 'Refresh QR pass' : 'Generate secure QR'} onPress={() => void refresh()} /> : null}
    {mode === 'nfc' && <Text style={ui.muted}>Ask the gym administrator to select QR or Both to use a pass with Expo Go.</Text>}
  </Page>;
}
