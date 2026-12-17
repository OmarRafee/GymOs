import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Card, Message, Page, Title, colors, ui } from '@/lib/ui';
type Invitation = { id: string; guest_name: string; guest_email: string | null; guest_phone: string | null; visit_on: string; status: string; created_at: string };
export default function GuestHistory() {
  const { session } = useSession(); const [rows,setRows]=useState<Invitation[]>([]); const [error,setError]=useState(''); const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;async function load(){if(!supabase||!session){setLoading(false);return;}const {data:link,error:e}=await supabase.from('member_user_links').select('member_id').eq('user_id',session.user.id).is('revoked_at',null).maybeSingle();if(e){if(active){setError(e.message);setLoading(false);}return;}if(!link){setLoading(false);return;}const {data,error:q}=await supabase.from('member_invitations').select('id,guest_name,guest_email,guest_phone,visit_on,status,created_at').eq('member_id',link.member_id).order('visit_on',{ascending:false}).limit(100);if(active){if(q)setError(q.message);setRows((data??[]) as Invitation[]);setLoading(false);}}void load();return()=>{active=false;}},[session?.user.id]);
  return <Page safeTop><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} contentContainerStyle={{gap:14,paddingBottom:50}}><Title eyebrow="YOUR GYM">Guest pass history</Title><Text style={ui.muted}>Friends you registered to visit your club.</Text>{error?<Message error>{error}</Message>:null}
    {loading?<Card><Text style={ui.muted}>Loading guest visits…</Text></Card>:rows.length?rows.map(row=><Card key={row.id}><View style={ui.row}><Text style={styles.name}>{row.guest_name}</Text><Text style={styles.status}>{row.status.replace('_',' ')}</Text></View><Text style={ui.muted}>{new Date(`${row.visit_on}T12:00:00`).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'long',year:'numeric'})}</Text><Text style={ui.muted}>{row.guest_email??row.guest_phone??'No contact supplied'}</Text></Card>):<Card><Text style={ui.strong}>No guests registered yet</Text><Text style={ui.muted}>Guest visits you register from Home will appear here.</Text></Card>}
  </ScrollView></Page>;
}
const styles={name:{color:colors.ink,fontSize:16,fontWeight:'900' as const},status:{color:colors.accent,fontSize:10,fontWeight:'900' as const,textTransform:'uppercase' as const}};
