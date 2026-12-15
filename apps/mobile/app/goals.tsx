import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type Goal = { id: string; title: string; goal_type: string; target_value: number | null; current_value: number | null; unit: string; target_date: string | null; status: string };
const types = ['weight', 'attendance', 'strength', 'custom'];
export default function Goals() {
  const { session } = useSession(); const [memberId, setMemberId] = useState(''); const [orgId, setOrgId] = useState('');
  const [goals, setGoals] = useState<Goal[]>([]); const [title, setTitle] = useState(''); const [type, setType] = useState('attendance');
  const [target, setTarget] = useState(''); const [current, setCurrent] = useState(''); const [unit, setUnit] = useState('days'); const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [error, setError] = useState(false);
  useEffect(() => { void load(); }, [session?.user.id]);
  async function load() {
    if (!supabase || !session) return;
    const { data: link, error: e } = await supabase.from('member_user_links').select('member_id').eq('user_id', session.user.id).is('revoked_at', null).maybeSingle();
    if (e) { setMessage(e.message); setError(true); return; } if (!link) return;
    const { data: member } = await supabase.from('members').select('organization_id').eq('id', link.member_id).maybeSingle(); if (!member) return;
    setMemberId(link.member_id); setOrgId(member.organization_id);
    const { data, error: queryError } = await supabase.from('member_goals').select('id,title,goal_type,target_value,current_value,unit,target_date,status').eq('member_id', link.member_id).order('created_at', { ascending: false });
    if (queryError) { setMessage(queryError.message); setError(true); } else setGoals((data ?? []) as Goal[]);
  }
  async function save() {
    if (!supabase || !memberId || !title.trim()) { setMessage('Give your goal a name.'); setError(true); return; }
    setBusy(true); setMessage(''); setError(false);
    const { data, error: saveError } = await supabase.from('member_goals').insert({ organization_id: orgId, member_id: memberId, title: title.trim(), goal_type: type, target_value: target ? Number(target) : null, current_value: current ? Number(current) : null, unit: unit.trim(), target_date: date || null }).select('id,title,goal_type,target_value,current_value,unit,target_date,status').single();
    setBusy(false); if (saveError) { setMessage(saveError.message); setError(true); return; }
    setGoals(rows => [data as Goal, ...rows]); setTitle(''); setTarget(''); setCurrent(''); setDate(''); setMessage('Goal saved to your member record.');
  }
  async function update(goal: Goal, status: string) {
    if (!supabase) return; const { error: e } = await supabase.from('member_goals').update({ status, updated_at: new Date().toISOString() }).eq('id', goal.id);
    if (e) { setMessage(e.message); setError(true); return; } setGoals(rows => rows.map(item => item.id === goal.id ? { ...item, status } : item));
  }
  return <Page safeTop><ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 50 }}><Title eyebrow="YOUR TRAINING">My goals</Title><Text style={ui.muted}>Set personal targets and update them as your training changes.</Text>
    {message ? <Message error={error}>{message}</Message> : null}
    <Card><Text style={ui.strong}>Create a goal</Text><TextInput value={title} onChangeText={setTitle} placeholder="Goal name" style={styles.input}/>
      <View style={styles.wrap}>{types.map(item => <Pressable key={item} onPress={() => setType(item)} style={[styles.chip, type === item && styles.selected]}><Text style={styles.chipText}>{item}</Text></Pressable>)}</View>
      <View style={styles.row}><TextInput value={current} onChangeText={setCurrent} keyboardType="decimal-pad" placeholder="Current" style={[styles.input,{flex:1}]}/><TextInput value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="Target" style={[styles.input,{flex:1}]}/></View>
      <View style={styles.row}><TextInput value={unit} onChangeText={setUnit} placeholder="Unit (kg, days…)" style={[styles.input,{flex:1}]}/><TextInput value={date} onChangeText={setDate} placeholder="Target date YYYY-MM-DD" style={[styles.input,{flex:1}]}/></View>
      <Action title={busy ? 'Saving…' : 'Save goal'} onPress={() => void save()} disabled={busy}/>
    </Card>
    <Text style={styles.heading}>Your goals</Text>{goals.length ? goals.map(goal => <Card key={goal.id}>
      <View style={ui.row}><Text style={ui.strong}>{goal.title}</Text><Text style={styles.status}>{goal.status}</Text></View>
      {goal.target_value != null ? <Text style={styles.progress}>{goal.current_value ?? 0} / {goal.target_value} {goal.unit}</Text> : null}
      {goal.target_date ? <Text style={ui.muted}>Target date: {new Date(`${goal.target_date}T12:00:00`).toLocaleDateString()}</Text> : null}
      {goal.status === 'active' ? <Action title="Mark complete" secondary onPress={() => void update(goal,'completed')}/> : <Action title="Reopen goal" secondary onPress={() => void update(goal,'active')}/>}
    </Card>) : <Card><Text style={ui.muted}>No goals yet. Add a simple target above to keep it visible.</Text></Card>}
  </ScrollView></Page>;
}
const styles = { input: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 12, color: colors.ink } as const, row: { flexDirection: 'row' as const, gap: 8 }, wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 }, chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.line }, selected: { backgroundColor: 'rgba(184,223,112,0.32)', borderColor: colors.accent }, chipText: { color: colors.ink, fontSize: 12, fontWeight: '700' as const, textTransform: 'capitalize' as const }, heading: { color: colors.ink, fontSize: 19, fontWeight: '900' as const }, status: { color: colors.accent, fontSize: 10, fontWeight: '900' as const, textTransform: 'uppercase' as const }, progress: { color: colors.ink, fontSize: 19, fontWeight: '900' as const } };
