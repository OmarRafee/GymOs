import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type Goal = { id: string; title: string; goal_type: string; target_value: number | null; current_value: number | null; unit: string; target_date: string | null; status: string };
const goalTypes = [{ id: 'weight', label: 'Weight' }, { id: 'attendance', label: 'Gym days' }, { id: 'strength', label: 'Strength' }, { id: 'custom', label: 'Custom' }];

export default function Goals() {
  const { session } = useSession();
  const [memberId, setMemberId] = useState(''); const [organizationId, setOrganizationId] = useState('');
  const [goals, setGoals] = useState<Goal[]>([]); const [title, setTitle] = useState(''); const [type, setType] = useState('attendance');
  const [target, setTarget] = useState(''); const [current, setCurrent] = useState(''); const [unit, setUnit] = useState('days'); const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [error, setError] = useState(false);
  useEffect(() => { void load(); }, [session?.user.id]);

  async function load() {
    if (!supabase || !session) return;
    const { data: link, error: linkError } = await supabase.from('member_user_links').select('member_id').eq('user_id', session.user.id).is('revoked_at', null).maybeSingle();
    if (linkError) { showError(linkError.message); return; } if (!link) return;
    const { data: member, error: memberError } = await supabase.from('members').select('organization_id').eq('id', link.member_id).maybeSingle();
    if (memberError || !member) { if (memberError) showError(memberError.message); return; }
    setMemberId(link.member_id); setOrganizationId(member.organization_id);
    const { data, error: queryError } = await supabase.from('member_goals').select('id,title,goal_type,target_value,current_value,unit,target_date,status').eq('member_id', link.member_id).order('created_at', { ascending: false });
    if (queryError) showError(queryError.message); else setGoals((data ?? []) as Goal[]);
  }
  function showError(text: string) { setMessage(text); setError(true); }
  async function save() {
    const targetNumber = target.trim() ? Number(target) : null; const currentNumber = current.trim() ? Number(current) : 0;
    if (!supabase || !memberId || !title.trim()) { showError('Enter a name for your goal.'); return; }
    if ((targetNumber !== null && (!Number.isFinite(targetNumber) || targetNumber <= 0)) || !Number.isFinite(currentNumber) || currentNumber < 0) { showError('Use positive numbers for your progress and target.'); return; }
    setBusy(true); setMessage(''); setError(false);
    const { data, error: saveError } = await supabase.from('member_goals').insert({ organization_id: organizationId, member_id: memberId, title: title.trim(), goal_type: type, target_value: targetNumber, current_value: currentNumber, unit: unit.trim(), target_date: date || null }).select('id,title,goal_type,target_value,current_value,unit,target_date,status').single();
    setBusy(false); if (saveError) { showError(saveError.message); return; }
    setGoals(rows => [data as Goal, ...rows]); setTitle(''); setTarget(''); setCurrent(''); setDate(''); setMessage('Goal saved to your member record.');
  }
  async function saveProgress(goal: Goal, value: string) {
    if (!supabase) return; const number = Number(value);
    if (!Number.isFinite(number) || number < 0) { showError('Progress must be zero or more.'); return; }
    setBusy(true); setMessage(''); setError(false);
    const { error: updateError } = await supabase.from('member_goals').update({ current_value: number, updated_at: new Date().toISOString() }).eq('id', goal.id);
    setBusy(false); if (updateError) { showError(updateError.message); return; }
    setGoals(rows => rows.map(row => row.id === goal.id ? { ...row, current_value: number } : row)); setMessage('Progress updated.');
  }
  async function setStatus(goal: Goal, status: string) {
    if (!supabase) return; setBusy(true);
    const { error: updateError } = await supabase.from('member_goals').update({ status, updated_at: new Date().toISOString() }).eq('id', goal.id);
    setBusy(false); if (updateError) { showError(updateError.message); return; }
    setGoals(rows => rows.map(row => row.id === goal.id ? { ...row, status } : row));
  }

  return <Page safeTop><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} contentContainerStyle={{ gap: 14, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
    <Title eyebrow="YOUR TRAINING">My goals</Title><Text style={ui.muted}>Create clear targets, update your progress, and see how close you are to each one.</Text>
    {message ? <Message error={error}>{message}</Message> : null}
    <Card><Text style={ui.strong}>Create a goal</Text><TextInput value={title} onChangeText={setTitle} placeholder="Example: Visit the gym 12 times" style={styles.input}/>
      <View style={styles.wrap}>{goalTypes.map(item => <Pressable key={item.id} onPress={() => { setType(item.id); if (item.id === 'weight') setUnit('kg'); if (item.id === 'attendance') setUnit('days'); }} style={[styles.chip, type === item.id && styles.selected]}><Text style={styles.chipText}>{item.label}</Text></Pressable>)}</View>
      <View style={styles.row}><TextInput value={current} onChangeText={setCurrent} keyboardType="decimal-pad" placeholder="Current progress" style={[styles.input,{flex:1}]}/><TextInput value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="Target" style={[styles.input,{flex:1}]}/></View>
      <View style={styles.row}><TextInput value={unit} onChangeText={setUnit} placeholder="Unit (kg, days)" style={[styles.input,{flex:1}]}/><TextInput value={date} onChangeText={setDate} placeholder="Target date YYYY-MM-DD" style={[styles.input,{flex:1}]}/></View>
      <Action title={busy ? 'Saving…' : 'Save goal'} onPress={() => void save()} disabled={busy}/>
    </Card>
    <Text style={styles.heading}>Your goals</Text>
    {goals.length ? goals.map(goal => <GoalCard key={goal.id} goal={goal} busy={busy} onSave={value => void saveProgress(goal, value)} onStatus={status => void setStatus(goal, status)}/>) : <Card><Text style={ui.muted}>No goals yet. Add a simple target above to start tracking.</Text></Card>}
  </ScrollView></Page>;
}

function GoalCard({ goal, busy, onSave, onStatus }: { goal: Goal; busy: boolean; onSave: (value: string) => void; onStatus: (status: string) => void }) {
  const [value, setValue] = useState(String(goal.current_value ?? 0));
  const percent = goal.target_value && goal.target_value > 0 ? Math.min(100, Math.round((Number(value || 0) / goal.target_value) * 100)) : null;
  return <Card>
    <View style={ui.row}><View style={{ flex: 1, gap: 3 }}><Text style={ui.strong}>{goal.title}</Text><Text style={styles.status}>{goalTypes.find(item => item.id === goal.goal_type)?.label ?? 'Custom'} · {goal.status}</Text></View></View>
    {percent !== null ? <><Text style={styles.progress}>{value || '0'} / {goal.target_value} {goal.unit}</Text><View style={styles.track}><View style={[styles.fill, { width: `${percent}%` }]}/></View><Text style={ui.muted}>{percent}% complete</Text></> : <Text style={ui.muted}>Current progress: {value} {goal.unit}</Text>}
    {goal.target_date ? <Text style={ui.muted}>Target date: {new Date(`${goal.target_date}T12:00:00`).toLocaleDateString()}</Text> : null}
    {goal.status === 'active' ? <><View style={styles.row}><TextInput value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="Update progress" style={[styles.input,{flex:1}]}/><Action title="Update" secondary onPress={() => onSave(value)} disabled={busy}/></View><Action title="Mark complete" onPress={() => onStatus('completed')} disabled={busy}/></> : <Action title="Reopen goal" secondary onPress={() => onStatus('active')} disabled={busy}/>}
  </Card>;
}

const styles = { input: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 12, color: colors.ink } as const, row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8 }, wrap: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 }, chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.line }, selected: { backgroundColor: 'rgba(184,223,112,0.32)', borderColor: colors.accent }, chipText: { color: colors.ink, fontSize: 12, fontWeight: '700' as const }, heading: { color: colors.ink, fontSize: 19, fontWeight: '900' as const }, status: { color: colors.accent, fontSize: 10, fontWeight: '800' as const, textTransform: 'uppercase' as const }, progress: { color: colors.ink, fontSize: 19, fontWeight: '900' as const }, track: { height: 9, borderRadius: 8, overflow: 'hidden' as const, backgroundColor: '#dfe9df' }, fill: { height: '100%' as const, backgroundColor: colors.accent, borderRadius: 8 } };
