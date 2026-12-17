import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type Exercise = { id: string; name: string; muscle_group: string };
type WorkoutLog = { id: string; exercise_id: string; performed_at: string; weight_kg: number; reps: number; sets: number };
type CheckIn = { occurred_at: string };
type Draft = { weight: string; reps: string; sets: string };
const weekDays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const emptyDraft = { weight: '', reps: '', sets: '' };

export default function Progress() {
  const { session } = useSession();
  const [memberId, setMemberId] = useState(''); const [organizationId, setOrganizationId] = useState('');
  const [exercises, setExercises] = useState<Exercise[]>([]); const [selectedId, setSelectedId] = useState('');
  const [logs, setLogs] = useState<WorkoutLog[]>([]); const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft); const [picker, setPicker] = useState(false);
  const [customName, setCustomName] = useState(''); const [customMuscle, setCustomMuscle] = useState('Other');
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(''); const [error, setError] = useState(false);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()));

  useEffect(() => { let active = true; async function load() {
    setLoading(true); if (!supabase || !session) { setLoading(false); return; }
    const { data: link, error: linkError } = await supabase.from('member_user_links').select('member_id').eq('user_id', session.user.id).is('revoked_at', null).maybeSingle();
    if (!active) return; if (linkError) { setNotice(linkError.message); setError(true); setLoading(false); return; }
    if (!link) { setLoading(false); return; }
    const { data: member, error: memberError } = await supabase.from('members').select('id,organization_id').eq('id', link.member_id).maybeSingle();
    if (!active) return; if (memberError || !member) { setNotice(memberError?.message ?? 'Your gym member record could not be found.'); setError(true); setLoading(false); return; }
    setMemberId(member.id); setOrganizationId(member.organization_id);
    const since = new Date(); since.setMonth(since.getMonth() - 12);
    const [exerciseResult, logResult, checkInResult] = await Promise.all([
      supabase.from('workout_exercises').select('id,name,muscle_group').eq('organization_id', member.organization_id).eq('is_active', true).order('sort_order').order('name'),
      supabase.from('workout_logs').select('id,exercise_id,performed_at,weight_kg,reps,sets').eq('member_id', member.id).order('performed_at', { ascending: false }).limit(250),
      supabase.from('attendance_events').select('occurred_at').eq('member_id', member.id).eq('event_type', 'check_in').gte('occurred_at', since.toISOString()).order('occurred_at', { ascending: false }),
    ]);
    if (!active) return;
    const failed = exerciseResult.error ?? logResult.error ?? checkInResult.error;
    if (failed) { setNotice(failed.message); setError(true); }
    const exerciseRows = (exerciseResult.data ?? []) as Exercise[]; const logRows = (logResult.data ?? []) as WorkoutLog[];
    setExercises(exerciseRows); setSelectedId(current => current || exerciseRows[0]?.id || ''); setLogs(logRows); setCheckIns((checkInResult.data ?? []) as CheckIn[]);
    setLoading(false);
  } void load(); return () => { active = false; }; }, [session?.user.id]);

  const checkInDays = useMemo(() => new Set(checkIns.map(row => dayKey(new Date(row.occurred_at)))), [checkIns]);
  const monthDays = useMemo(() => { const start = new Date(month.getFullYear(), month.getMonth(), 1); const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(); return [...Array(start.getDay()).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]; }, [month]);
  const attendanceAnalysis = useMemo(() => {
    const today = new Date(); today.setHours(23, 59, 59, 999); const from = new Date(today); from.setDate(today.getDate() - 29); from.setHours(0, 0, 0, 0); const prevFrom = new Date(from); prevFrom.setDate(from.getDate() - 30);
    const recent = new Set<string>(), previous = new Set<string>(); checkIns.forEach(row => { const d = new Date(row.occurred_at); if (d >= from && d <= today) recent.add(dayKey(d)); else if (d >= prevFrom && d < from) previous.add(dayKey(d)); });
    let cursor = new Date(); cursor.setHours(0, 0, 0, 0); if (!checkInDays.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1); let streak = 0; while (checkInDays.has(dayKey(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1); }
    return { monthCount: [...checkInDays].filter(key => key.startsWith(`${month.getFullYear()}-${pad(month.getMonth() + 1)}-`)).length, recentCount: recent.size, difference: recent.size - previous.size, streak };
  }, [checkIns, checkInDays, month]);
  const selectedExercise = exercises.find(item => item.id === selectedId);
  const history = selectedExercise ? logs.filter(row => row.exercise_id === selectedExercise.id) : [];
  const latest = history[0], previous = history[1];

  async function saveWorkout() {
    const weight = Number(draft.weight), reps = Number(draft.reps), sets = Number(draft.sets);
    if (!supabase || !memberId || !organizationId || !selectedExercise) return;
    if (!Number.isFinite(weight) || weight <= 0 || !Number.isInteger(reps) || reps < 1 || reps > 100 || !Number.isInteger(sets) || sets < 1 || sets > 50) { setError(true); setNotice('Enter a weight, 1–100 reps, and 1–50 sets.'); return; }
    setBusy(true); setNotice(''); setError(false);
    const { data, error: saveError } = await supabase.from('workout_logs').insert({ organization_id: organizationId, member_id: memberId, exercise_id: selectedExercise.id, weight_kg: weight, reps, sets, performed_at: new Date().toISOString() }).select('id,exercise_id,performed_at,weight_kg,reps,sets').single();
    setBusy(false); if (saveError) { setError(true); setNotice(saveError.message); return; }
    setLogs(current => [data as WorkoutLog, ...current]); setNotice(`${selectedExercise.name} saved to your progress.`);
  }
  async function addExercise() {
    const name = customName.trim(); if (!supabase || !memberId || !organizationId || !name) { setError(true); setNotice('Enter an exercise name first.'); return; }
    setBusy(true); setNotice(''); setError(false);
    const { data, error: saveError } = await supabase.from('workout_exercises').insert({ organization_id: organizationId, owner_member_id: memberId, name, muscle_group: customMuscle.trim() || 'Other', sort_order: 999 }).select('id,name,muscle_group').single();
    setBusy(false); if (saveError) { setError(true); setNotice(saveError.code === '23505' ? 'You already have an exercise with that name.' : saveError.message); return; }
    setExercises(current => [...current, data as Exercise]); setSelectedId(data.id); setDraft(emptyDraft); setCustomName(''); setNotice(`${name} added. Enter its weight, reps, and sets.`);
  }
  function deleteWorkout(row: WorkoutLog) {
    Alert.alert('Delete workout entry?', 'This removes the selected entry from your progress history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeWorkout(row) },
    ]);
  }
  async function removeWorkout(row: WorkoutLog) {
    if (!supabase) return;
    setBusy(true); setNotice(''); setError(false);
    const { error: deleteError } = await supabase.from('workout_logs').delete().eq('id', row.id);
    setBusy(false);
    if (deleteError) { setError(true); setNotice(deleteError.message); return; }
    setLogs(current => current.filter(item => item.id !== row.id));
    setNotice('Workout entry deleted.');
  }
  function selectExercise(exercise: Exercise) { setSelectedId(exercise.id); setPicker(false); setDraft(emptyDraft); }

  return <Page safeTop><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} contentContainerStyle={{ gap: 14, paddingBottom: 116 }} showsVerticalScrollIndicator={false}>
    <Title eyebrow="YOUR TRAINING">Progress</Title><Text style={ui.muted}>See your gym attendance and track strength changes over time.</Text>
    {notice ? <Message error={error}>{notice}</Message> : null}
    {loading ? <Card><Text style={ui.muted}>Loading your progress…</Text></Card> : !memberId ? <Card><Text style={ui.strong}>Link your gym membership</Text><Text style={ui.muted}>Connect your club account to see attendance and save workout results.</Text><Link href="/link-member" asChild><Action title="Link membership" onPress={() => {}} /></Link></Card> : <>
      <Card><View style={ui.row}><Text style={styles.cardTitle}>Gym attendance</Text><View style={ui.row}><Pressable accessibilityLabel="Previous month" onPress={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() - 1, 1))} style={styles.monthButton}><Text style={styles.monthArrow}>‹</Text></Pressable><Pressable accessibilityLabel="Next month" onPress={() => setMonth(value => new Date(value.getFullYear(), value.getMonth() + 1, 1))} style={styles.monthButton}><Text style={styles.monthArrow}>›</Text></Pressable></View></View>
        <Text style={styles.monthTitle}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text><View style={styles.calendarGrid}>{weekDays.map((day, i) => <Text key={`${day}${i}`} style={styles.weekday}>{day}</Text>)}{monthDays.map((day, i) => { if (!day) return <View key={`b${i}`} style={styles.dayCell}/>; const d = new Date(month.getFullYear(), month.getMonth(), day), key = dayKey(d), visited = checkInDays.has(key), selected = selectedDay === key; return <Pressable key={key} onPress={() => setSelectedDay(key)} style={[styles.dayCell, selected && styles.daySelected]}><Text style={[styles.dayNumber, visited && styles.dayVisited]}>{day}</Text>{visited ? <View style={styles.visitDot}/> : null}</Pressable>; })}</View>
        <Text style={ui.muted}>{checkInDays.has(selectedDay) ? `Gym visit recorded on ${formatDay(selectedDay)}.` : `No gym visit recorded on ${formatDay(selectedDay)}.`}</Text>
      </Card>
      <View style={styles.analysisGrid}><Card><Text style={ui.label}>THIS MONTH</Text><Text style={styles.analysisValue}>{attendanceAnalysis.monthCount}</Text><Text style={ui.muted}>active days</Text></Card><Card><Text style={ui.label}>CURRENT STREAK</Text><Text style={styles.analysisValue}>{attendanceAnalysis.streak}</Text><Text style={ui.muted}>days</Text></Card></View>
      <Card dark><Text style={ui.strong}>Attendance insight</Text><Text style={ui.muted}>{attendanceAnalysis.recentCount} gym days in the last 30 days. {attendanceAnalysis.difference > 0 ? `${attendanceAnalysis.difference} more than the previous period.` : attendanceAnalysis.difference < 0 ? `${Math.abs(attendanceAnalysis.difference)} fewer than the previous period.` : 'The same as the previous period.'}</Text></Card>
      <View style={{ gap: 4 }}><Text style={ui.label}>STRENGTH LOG</Text><Text style={styles.sectionTitle}>Track a workout</Text><Text style={ui.muted}>Choose an exercise, enter the same three fields, and compare saved sessions.</Text></View>
      <Card>
        <Text style={ui.label}>EXERCISE</Text><Pressable accessibilityRole="button" onPress={() => setPicker(true)} style={styles.exercisePicker}><View style={{ flex: 1, gap: 3 }}><Text style={styles.exerciseName}>{selectedExercise?.name ?? 'Choose exercise'}</Text><Text style={ui.muted}>{selectedExercise?.muscle_group ?? 'Select from your gym list'}</Text></View><Text style={styles.monthArrow}>⌄</Text></Pressable>
        {selectedExercise ? <>
          <View style={ui.row}><Text style={styles.lastSet}>{latest ? `Last: ${latest.weight_kg} kg · ${latest.reps} reps · ${latest.sets} sets` : 'No entries yet — add your first set.'}</Text>{latest && previous ? <Text style={styles.changeText}>{Number(latest.weight_kg) >= Number(previous.weight_kg) ? '+' : ''}{(Number(latest.weight_kg) - Number(previous.weight_kg)).toFixed(1)} kg</Text> : null}</View>
          {latest && previous ? <Text style={ui.muted}>Previous session: {formatDay(dayKey(new Date(previous.performed_at)))} · {previous.weight_kg} kg × {previous.reps} × {previous.sets}</Text> : null}
          <View style={styles.inputRow}><NumberInput label="WEIGHT · KG" value={draft.weight} onChangeText={v => setDraft(s => ({ ...s, weight: v }))} decimal/><NumberInput label="REPS" value={draft.reps} onChangeText={v => setDraft(s => ({ ...s, reps: v }))}/><NumberInput label="SETS" value={draft.sets} onChangeText={v => setDraft(s => ({ ...s, sets: v }))}/></View>
          <Action title={busy ? 'Saving…' : 'Save workout'} onPress={() => void saveWorkout()} disabled={busy} secondary/>
          {history.length ? <View style={{ gap: 8 }}><Text style={ui.label}>RECENT SESSIONS</Text>{history.slice(0, 8).map(row => <View key={row.id} style={styles.historyRow}><View style={{ flex: 1 }}><Text style={ui.muted}>{formatDay(dayKey(new Date(row.performed_at)))}</Text><Text style={styles.lastSet}>{row.weight_kg} kg × {row.reps} reps × {row.sets} sets</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Delete workout entry" disabled={busy} onPress={() => deleteWorkout(row)} style={styles.deleteButton}><Text style={styles.deleteText}>Delete</Text></Pressable></View>)}</View> : null}
        </> : <Text style={ui.muted}>The gym has not added exercises yet. You can add your own below.</Text>}
        <View style={styles.divider}/><Text style={ui.strong}>Exercise not listed?</Text><Text style={ui.muted}>Add a personal movement; it uses the same tracking fields.</Text>
        <TextInput value={customName} onChangeText={setCustomName} placeholder="Exercise name" placeholderTextColor="#718398" style={styles.inviteInput}/><TextInput value={customMuscle} onChangeText={setCustomMuscle} placeholder="Muscle group" placeholderTextColor="#718398" style={styles.inviteInput}/><Action title={busy ? 'Saving…' : 'Add exercise'} onPress={() => void addExercise()} disabled={busy} secondary/>
      </Card>
      <Text style={styles.disclaimer}>Workout entries are saved to your GymOS member record. Changes are based on the sessions you log.</Text>
    </>}
    <Modal visible={picker} transparent animationType="fade" onRequestClose={() => setPicker(false)}><View style={styles.modalBackdrop}><View style={styles.modalCard}><View style={ui.row}><Text style={styles.sectionTitle}>Choose exercise</Text><Pressable onPress={() => setPicker(false)}><Text style={styles.monthArrow}>×</Text></Pressable></View><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} style={{ maxHeight: 420 }}>{exercises.map(exercise => <Pressable key={exercise.id} onPress={() => selectExercise(exercise)} style={styles.exerciseOption}><View><Text style={styles.exerciseName}>{exercise.name}</Text><Text style={ui.muted}>{exercise.muscle_group}</Text></View><Text style={styles.monthArrow}>›</Text></Pressable>)}</ScrollView></View></View></Modal>
  </ScrollView></Page>;
}
function NumberInput({ label, value, onChangeText, decimal = false }: { label: string; value: string; onChangeText: (value: string) => void; decimal?: boolean }) { return <View style={{ flex: 1, gap: 5 }}><Text style={styles.inputLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} keyboardType="decimal-pad" placeholder={decimal ? 'kg' : label.toLowerCase()} placeholderTextColor="#718398" style={styles.input}/></View>; }
function dayKey(date: Date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
function pad(value: number) { return String(value).padStart(2, '0'); }
function formatDay(key: string) { return new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
const styles = {
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' as const }, monthTitle: { color: colors.accent, fontSize: 14, fontWeight: '800' as const },
  monthButton: { width: 33, height: 33, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: 'rgba(71,119,77,0.10)' }, monthArrow: { color: colors.accent, fontSize: 23, lineHeight: 27, fontWeight: '700' as const },
  calendarGrid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, marginVertical: 2 }, weekday: { width: '14.2857%' as const, textAlign: 'center' as const, color: colors.muted, fontSize: 10, fontWeight: '800' as const, paddingVertical: 8 },
  dayCell: { width: '14.2857%' as const, height: 40, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: 12 }, daySelected: { backgroundColor: 'rgba(184,223,112,0.35)', borderWidth: 1, borderColor: 'rgba(71,119,77,0.38)' },
  dayNumber: { color: colors.ink, fontSize: 12, fontWeight: '600' as const }, dayVisited: { color: colors.accent, fontWeight: '900' as const }, visitDot: { position: 'absolute' as const, bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  analysisGrid: { flexDirection: 'row' as const, gap: 10 }, analysisValue: { color: colors.accent, fontSize: 28, fontWeight: '900' as const }, sectionTitle: { color: colors.ink, fontSize: 20, fontWeight: '900' as const }, exerciseName: { color: colors.ink, fontSize: 15, fontWeight: '900' as const }, changeText: { color: colors.accent, fontSize: 12, fontWeight: '900' as const },
  exercisePicker: { flexDirection: 'row' as const, alignItems: 'center' as const, padding: 13, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: 'rgba(255,255,255,0.8)', marginBottom: 10 }, exerciseOption: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line },
  lastSet: { color: colors.ink, fontSize: 12, fontWeight: '800' as const }, historyRow: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8, paddingVertical: 7, borderTopWidth: 1, borderColor: colors.line }, deleteButton: { minHeight: 34, justifyContent: 'center' as const, paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#fae9e7' }, deleteText: { color: '#9d342d', fontSize: 11, fontWeight: '800' as const },
  inputRow: { flexDirection: 'row' as const, gap: 8 }, inputLabel: { color: colors.muted, fontSize: 9, fontWeight: '900' as const }, input: { height: 43, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10, color: colors.ink, fontSize: 13, fontWeight: '800' as const },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 5 }, inviteInput: { height: 46, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, color: colors.ink, fontSize: 13 }, disclaimer: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: 'center' as const, paddingHorizontal: 8 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(12,23,19,0.38)', justifyContent: 'center' as const, padding: 22 }, modalCard: { backgroundColor: '#F4FAF3', borderRadius: 24, padding: 18, gap: 12, borderWidth: 1, borderColor: '#fff' },
};
