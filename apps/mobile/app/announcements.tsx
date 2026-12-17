import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Card, Message, Page, Title, colors, ui } from '@/lib/ui';
type Announcement = { id: string; title: string; body: string; starts_at: string; ends_at: string | null; branches: { name: string } | null };
export default function Announcements() {
  const { session } = useSession(); const [rows, setRows] = useState<Announcement[]>([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; async function load() {
    if (!supabase || !session) { setLoading(false); return; }
    const { data: link, error: e } = await supabase.from('member_user_links').select('member_id').eq('user_id',session.user.id).is('revoked_at',null).maybeSingle();
    if (e) { if (active) { setError(e.message); setLoading(false); } return; } if (!link) { setLoading(false); return; }
    const { data: member } = await supabase.from('members').select('organization_id,home_branch_id').eq('id',link.member_id).maybeSingle(); if (!member) { setLoading(false); return; }
    let query = supabase.from('gym_announcements').select('id,title,body,starts_at,ends_at,branches(name)').eq('organization_id',member.organization_id).order('starts_at',{ascending:false});
    if (member.home_branch_id) query = query.or(`branch_id.is.null,branch_id.eq.${member.home_branch_id}`);
    const { data, error: q } = await query; if (active) { if(q) setError(q.message); setRows((data ?? []) as unknown as Announcement[]); setLoading(false); }
  } void load(); const channel = supabase?.channel(`announcements-${session?.user.id}`).on('postgres_changes',{event:'*',schema:'public',table:'gym_announcements'},()=>void load()).subscribe(); return () => { active = false; if(channel) void supabase?.removeChannel(channel); }; },[session?.user.id]);
  return <Page safeTop><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} contentContainerStyle={{gap:14,paddingBottom:50}}><Title eyebrow="YOUR GYM">Gym updates</Title><Text style={ui.muted}>Announcements from your gym team.</Text>{error ? <Message error>{error}</Message> : null}
    {loading ? <Card><Text style={ui.muted}>Loading updates…</Text></Card> : rows.length ? rows.map(row => <Card key={row.id}><View style={ui.row}><Text style={styles.title}>{row.title}</Text>{row.branches?.name ? <Text style={styles.branch}>{row.branches.name}</Text> : null}</View><Text style={ui.muted}>{row.body}</Text><Text style={styles.date}>{new Date(row.starts_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</Text></Card>) : <Card><Text style={ui.strong}>No current updates</Text><Text style={ui.muted}>Your gym announcements will appear here.</Text></Card>}
    </ScrollView></Page>;
}
const styles = { title: { color: colors.ink, fontSize: 17, fontWeight: '900' as const, flex: 1 }, branch: { color: colors.accent, fontSize: 10, fontWeight: '800' as const }, date: { color: colors.muted, fontSize: 10 } };
