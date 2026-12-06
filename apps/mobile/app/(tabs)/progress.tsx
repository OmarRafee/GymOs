import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type Exercise = { id: string; name: string; muscle_group: string };
type WorkoutLog = { id: string; exercise_id: string; performed_at: string; weight_kg: number; reps: number; sets: number };
type CheckIn = { occurred_at: string };
type Invitation = { id: string; guest_name: string; visit_on: string; status: string };
type Draft = { weight: string; reps: string; sets: string };

const weekDays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function Progress() {
  const { session } = useSession();
  const [memberId, setMemberId] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [allowInvitations, setAllowInvitations] = useState(false);
  const [guestLimit, setGuestLimit] = useState(1);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [visitOn, setVisitOn] = useState(dayKey(new Date()));
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()));

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      if (!supabase || !session) { setLoading(false); return; }
      const { data: link, error: linkError } = await supabase.from('member_user_links')
        .select('member_id').eq('user_id', session.user.id).is('revoked_at', null).maybeSingle();
      if (!active) return;
      if (linkError) { setNotice(linkError.message); setError(true); setLoading(false); return; }
      if (!link) { setLoading(false); return; }

      const { data: member, error: memberError } = await supabase.from('members')
        .select('id,organization_id').eq('id', link.member_id).maybeSingle();
      if (!active) return;
      if (memberError || !member) { setNotice(memberError?.message ?? 'Your gym member record could not be found.'); setError(true); setLoading(false); return; }
      setMemberId(member.id);
      setOrganizationId(member.organization_id);

      const since = new Date(); since.setMonth(since.getMonth() - 12);
      const [exerciseResult, logResult, checkInResult, featureResult, invitationResult] = await Promise.all([
        supabase.from('workout_exercises').select('id,name,muscle_group').eq('organization_id', member.organization_id).eq('is_active', true).order('sort_order').order('name'),
        supabase.from('workout_logs').select('id,exercise_id,performed_at,weight_kg,reps,sets').eq('member_id', member.id).order('performed_at', { ascending: false }).limit(250),
        supabase.from('attendance_events').select('occurred_at').eq('member_id', member.id).eq('event_type', 'check_in').gte('occurred_at', since.toISOString()).order('occurred_at', { ascending: false }),
        supabase.from('member_app_features').select('allow_guest_invitations,max_guest_invites_per_day').eq('organization_id', member.organization_id).maybeSingle(),
        supabase.from('member_invitations').select('id,guest_name,visit_on,status').eq('member_id', member.id).order('visit_on', { ascending: false }).limit(20),
      ]);
      if (!active) return;
      const failed = exerciseResult.error ?? logResult.error ?? checkInResult.error ?? featureResult.error ?? invitationResult.error;
      if (failed) { setNotice(failed.message); setError(true); }
      const loadedLogs = (logResult.data ?? []) as WorkoutLog[];
      setExercises((exerciseResult.data ?? []) as Exercise[]);
      setLogs(loadedLogs);
      setCheckIns((checkInResult.data ?? []) as CheckIn[]);
      setAllowInvitations(Boolean(featureResult.data?.allow_guest_invitations));
      setGuestLimit(featureResult.data?.max_guest_invites_per_day ?? 1);
      setInvitations((invitationResult.data ?? []) as Invitation[]);
      setDrafts(Object.fromEntries((exerciseResult.data ?? []).map(exercise => {
        const latest = loadedLogs.find(log => log.exercise_id === exercise.id);
        return [exercise.id, { weight: latest ? String(latest.weight_kg) : '', reps: latest ? String(latest.reps) : '', sets: latest ? String(latest.sets) : '3' }];
      })));
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [session?.user.id]);

  const checkInDays = useMemo(() => new Set(checkIns.map(row => dayKey(new Date(row.occurred_at)))), [checkIns]);
  const monthDays = useMemo(() => {
    const start = new Date(month.getFullYear(), month.getMonth(), 1);
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(start.getDay()).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)];
  }, [month]);
  const attendanceAnalysis = useMemo(() => {
    const today = new Date(); today.setHours(23, 59, 59, 999);
    const from = new Date(today); from.setDate(today.getDate() - 29); from.setHours(0, 0, 0, 0);
    const previousFrom = new Date(from); previousFrom.setDate(from.getDate() - 30);
    const recent = new Set<string>(); const previous = new Set<string>();
    checkIns.forEach(row => {
      const date = new Date(row.occurred_at);
      if (date >= from && date <= today) recent.add(dayKey(date));
      else if (date >= previousFrom && date < from) previous.add(dayKey(date));
    });
    let cursor = new Date(); cursor.setHours(0, 0, 0, 0);
    if (!checkInDays.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (checkInDays.has(dayKey(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1); }
    const monthCount = [...checkInDays].filter(key => key.startsWith(`${month.getFullYear()}-${pad(month.getMonth() + 1)}-`)).length;
    return { monthCount, recentCount: recent.size, difference: recent.size - previous.size, streak };
  }, [checkIns, checkInDays, month]);

  const logsByExercise = useMemo(() => {
    const grouped = new Map<string, WorkoutLog[]>();
    logs.forEach(log => grouped.set(log.exercise_id, [...(grouped.get(log.exercise_id) ?? []), log]));
    return grouped;
  }, [logs]);

  async function saveWorkout(exercise: Exercise) {
    const draft = drafts[exercise.id];
    const weight = Number(draft?.weight); const reps = Number(draft?.reps); const sets = Number(draft?.sets);
    if (!supabase || !memberId || !organizationId) return;
    if (!Number.isFinite(weight) || weight <= 0 || !Number.isInteger(reps) || reps < 1 || !Number.isInteger(sets) || sets < 1) {
      setError(true); setNotice('Enter a weight, rep count, and set count greater than zero.'); return;
    }
    setBusyId(exercise.id); setNotice(''); setError(false);
    const { data, error: saveError } = await supabase.from('workout_logs').insert({
      organization_id: organizationId, member_id: memberId, exercise_id: exercise.id,
      weight_kg: weight, reps, sets, performed_at: new Date().toISOString(),
    }).select('id,exercise_id,performed_at,weight_kg,reps,sets').single();
    setBusyId('');
    if (saveError) { setError(true); setNotice(saveError.message); return; }
    setLogs(current => [data as WorkoutLog, ...current]);
    setNotice(`${exercise.name} saved to your progress.`);
  }

  async function inviteGuest() {
    if (!supabase || !guestName.trim()) { setError(true); setNotice('Enter your guest’s name.'); return; }
    if (!guestEmail.trim() && !guestPhone.trim()) { setError(true); setNotice('Add an email address or phone number for your guest.'); return; }
    setBusyId('invitation'); setNotice(''); setError(false);
    const { error: inviteError } = await supabase.rpc('register_member_invitation', {
      p_guest_name: guestName.trim(), p_guest_email: guestEmail.trim() || null,
      p_guest_phone: guestPhone.trim() || null, p_visit_on: visitOn,
    });
    setBusyId('');
    if (inviteError) { setError(true); setNotice(inviteError.message.includes('DAILY_GUEST_LIMIT_REACHED') ? 'You have used all guest invitations for this day.' : inviteError.message); return; }
    const { data } = await supabase.from('member_invitations').select('id,guest_name,visit_on,status').eq('member_id', memberId).order('visit_on', { ascending: false }).limit(20);
    setInvitations((data ?? []) as Invitation[]);
    setGuestName(''); setGuestEmail(''); setGuestPhone('');
    setNotice('Your guest is registered. They can give their name at the front desk.');
  }

  function changeMonth(offset: number) {
    setMonth(current => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  return <Page><ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 116 }} showsVerticalScrollIndicator={false}>
    <Title eyebrow="YOUR TRAINING">Progress</Title>
    <Text style={ui.muted}>See your gym routine, attendance rhythm, and strength changes over time.</Text>
    {notice ? <Message error={error}>{notice}</Message> : null}
    {loading ? <Card><Text style={ui.muted}>Loading your progress…</Text></Card> : !memberId ? <Card>
      <Text style={ui.strong}>Link your gym membership</Text>
      <Text style={ui.muted}>Connect your club account to see attendance and save workout results.</Text>
      <Link href="/link-member" asChild><Action title="Link membership" onPress={() => {}} /></Link>
    </Card> : <>
      <Card>
        <View style={ui.row}>
          <Text style={styles.cardTitle}>Gym attendance</Text>
          <View style={ui.row}>
            <Pressable accessibilityLabel="Previous month" onPress={() => changeMonth(-1)} style={styles.monthButton}><Text style={styles.monthArrow}>‹</Text></Pressable>
            <Pressable accessibilityLabel="Next month" onPress={() => changeMonth(1)} style={styles.monthButton}><Text style={styles.monthArrow}>›</Text></Pressable>
          </View>
        </View>
        <Text style={styles.monthTitle}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
        <View style={styles.calendarGrid}>
          {weekDays.map((day, index) => <Text key={`${day}-${index}`} style={styles.weekday}>{day}</Text>)}
          {monthDays.map((day, index) => {
            if (!day) return <View key={`blank-${index}`} style={styles.dayCell} />;
            const date = new Date(month.getFullYear(), month.getMonth(), day);
            const key = dayKey(date); const visited = checkInDays.has(key); const selected = selectedDay === key;
            return <Pressable key={key} accessibilityLabel={`${date.toDateString()}${visited ? ', gym visit' : ''}`} onPress={() => setSelectedDay(key)} style={[styles.dayCell, selected && styles.daySelected]}>
              <Text style={[styles.dayNumber, visited && styles.dayVisited, selected && styles.dayNumberSelected]}>{day}</Text>
              {visited ? <View style={[styles.visitDot, selected && styles.visitDotSelected]} /> : null}
            </Pressable>;
          })}
        </View>
        <Text style={ui.muted}>{checkInDays.has(selectedDay) ? `Gym visit recorded on ${formatDay(selectedDay)}.` : `No gym visit recorded on ${formatDay(selectedDay)}.`}</Text>
      </Card>

      <View style={styles.analysisGrid}>
        <Card><Text style={ui.label}>THIS MONTH</Text><Text style={styles.analysisValue}>{attendanceAnalysis.monthCount}</Text><Text style={ui.muted}>active gym days</Text></Card>
        <Card><Text style={ui.label}>CURRENT STREAK</Text><Text style={styles.analysisValue}>{attendanceAnalysis.streak}</Text><Text style={ui.muted}>consecutive days</Text></Card>
      </View>
      <Card dark>
        <Text style={ui.strong}>Attendance insight</Text>
        <Text style={ui.muted}>You visited {attendanceAnalysis.recentCount} distinct days in the last 30 days. {attendanceAnalysis.difference > 0 ? `That is ${attendanceAnalysis.difference} more active days than the previous 30 days.` : attendanceAnalysis.difference < 0 ? `That is ${Math.abs(attendanceAnalysis.difference)} fewer active days than the previous 30 days.` : 'That matches your active days in the previous 30 days.'}</Text>
      </Card>

      {allowInvitations ? <>
        <View style={{ gap: 4, marginTop: 4 }}><Text style={ui.label}>GUEST ACCESS</Text><Text style={styles.sectionTitle}>Invite a friend</Text><Text style={ui.muted}>Your gym allows up to {guestLimit} guest {guestLimit === 1 ? 'invitation' : 'invitations'} per day. Add your friend’s name and one contact method.</Text></View>
        <Card>
          <TextInput value={guestName} onChangeText={setGuestName} placeholder="Guest full name" placeholderTextColor="#718398" style={styles.inviteInput} />
          <TextInput value={guestEmail} onChangeText={setGuestEmail} keyboardType="email-address" autoCapitalize="none" placeholder="Guest email (optional)" placeholderTextColor="#718398" style={styles.inviteInput} />
          <TextInput value={guestPhone} onChangeText={setGuestPhone} keyboardType="phone-pad" placeholder="Guest phone (optional)" placeholderTextColor="#718398" style={styles.inviteInput} />
          <TextInput value={visitOn} onChangeText={setVisitOn} placeholder="Visit date: YYYY-MM-DD" placeholderTextColor="#718398" style={styles.inviteInput} />
          <Action title={busyId === 'invitation' ? 'Registering…' : 'Register guest'} onPress={() => void inviteGuest()} disabled={Boolean(busyId)} />
          {invitations.map(invitation => <View key={invitation.id} style={styles.invitationRow}><Text style={styles.lastSet}>{invitation.guest_name} · {formatDay(invitation.visit_on)}</Text><Text style={styles.invitationStatus}>{invitation.status.replace('_', ' ')}</Text></View>)}
        </Card>
      </> : null}

      <View style={{ gap: 4, marginTop: 4 }}><Text style={ui.label}>STRENGTH LOG</Text><Text style={styles.sectionTitle}>Your exercises</Text><Text style={ui.muted}>Enter your best working set today. Every save becomes part of your personal history.</Text></View>
      {exercises.length ? exercises.map(exercise => {
        const history = logsByExercise.get(exercise.id) ?? [];
        const latest = history[0]; const previous = history[1]; const draft = drafts[exercise.id] ?? { weight: '', reps: '', sets: '3' };
        const weightChange = latest && previous ? Number(latest.weight_kg) - Number(previous.weight_kg) : null;
        return <Card key={exercise.id}>
          <View style={ui.row}><View style={{ flex: 1, gap: 3 }}><Text style={styles.exerciseName}>{exercise.name}</Text><Text style={ui.muted}>{exercise.muscle_group}</Text></View>
            {weightChange !== null ? <Text style={styles.changeText}>{weightChange > 0 ? '+' : ''}{weightChange.toFixed(1)} kg</Text> : null}</View>
          <Text style={styles.lastSet}>{latest ? `Last: ${latest.weight_kg} kg · ${latest.reps} reps · ${latest.sets} sets` : 'No entries yet — add your first set.'}</Text>
          {latest && previous ? <Text style={ui.muted}>Compared with {formatDay(dayKey(new Date(previous.performed_at)))}: {weightChange === 0 ? 'same weight' : `${Math.abs(weightChange!).toFixed(1)} kg ${weightChange! > 0 ? 'more' : 'less'}`}; {latest.reps} reps vs {previous.reps}.</Text> : null}
          <View style={styles.inputRow}>
            <NumberInput label="WEIGHT · KG" value={draft.weight} onChangeText={value => setDrafts(current => ({ ...current, [exercise.id]: { ...draft, weight: value } }))} decimal />
            <NumberInput label="REPS" value={draft.reps} onChangeText={value => setDrafts(current => ({ ...current, [exercise.id]: { ...draft, reps: value } }))} />
            <NumberInput label="SETS" value={draft.sets} onChangeText={value => setDrafts(current => ({ ...current, [exercise.id]: { ...draft, sets: value } }))} />
          </View>
          <Action title={busyId === exercise.id ? 'Saving…' : 'Save workout'} onPress={() => void saveWorkout(exercise)} disabled={Boolean(busyId)} secondary />
        </Card>;
      }) : <Card><Text style={ui.strong}>Exercise list is not available yet</Text><Text style={ui.muted}>Apply the workout tracking migration and seed data to load the gym’s exercise list.</Text></Card>}
      <Text style={styles.disclaimer}>Workout entries are saved to your GymOS member record. Use the history to track your own progress; exercise suggestions are not medical advice.</Text>
    </>}
  </ScrollView></Page>;
}

function NumberInput({ label, value, onChangeText, decimal = false }: { label: string; value: string; onChangeText: (value: string) => void; decimal?: boolean }) {
  return <View style={{ flex: 1, gap: 5 }}>
    <Text style={styles.inputLabel}>{label}</Text>
    <TextInput value={value} onChangeText={onChangeText} keyboardType="decimal-pad" placeholder={decimal ? '0.0' : '0'} placeholderTextColor="#718398" style={styles.input} />
  </View>;
}

function dayKey(date: Date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
function pad(value: number) { return String(value).padStart(2, '0'); }
function formatDay(key: string) { return new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }

const styles = {
  cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' as const },
  monthTitle: { color: colors.accent, fontSize: 14, fontWeight: '800' as const, marginTop: -3 },
  monthButton: { width: 33, height: 33, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: 'rgba(71,119,77,0.10)' },
  monthArrow: { color: colors.accent, fontSize: 23, lineHeight: 27, fontWeight: '700' as const },
  calendarGrid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, marginVertical: 2 },
  weekday: { width: '14.2857%' as const, textAlign: 'center' as const, color: colors.muted, fontSize: 10, fontWeight: '800' as const, paddingVertical: 8 },
  dayCell: { width: '14.2857%' as const, height: 40, alignItems: 'center' as const, justifyContent: 'center' as const, borderRadius: 12 },
  daySelected: { backgroundColor: 'rgba(184,223,112,0.35)', borderWidth: 1, borderColor: 'rgba(71,119,77,0.38)' },
  dayNumber: { color: colors.ink, fontSize: 12, fontWeight: '600' as const },
  dayVisited: { color: colors.accent, fontWeight: '900' as const },
  dayNumberSelected: { color: colors.ink },
  visitDot: { position: 'absolute' as const, bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  visitDotSelected: { backgroundColor: colors.ink },
  analysisGrid: { flexDirection: 'row' as const, gap: 10 },
  analysisValue: { color: colors.accent, fontSize: 28, fontWeight: '900' as const },
  sectionTitle: { color: colors.ink, fontSize: 21, fontWeight: '900' as const },
  exerciseName: { color: colors.ink, fontSize: 15, fontWeight: '900' as const },
  changeText: { color: colors.accent, fontSize: 12, fontWeight: '900' as const },
  lastSet: { color: colors.ink, fontSize: 12, fontWeight: '800' as const },
  inputRow: { flexDirection: 'row' as const, gap: 8 },
  inputLabel: { color: colors.muted, fontSize: 9, fontWeight: '900' as const },
  input: { height: 43, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.86)', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 10, color: colors.ink, fontSize: 13, fontWeight: '800' as const },
  disclaimer: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: 'center' as const, paddingHorizontal: 8 },
  inviteInput: { height: 46, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, color: colors.ink, fontSize: 13 },
  invitationRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  invitationStatus: { color: colors.accent, fontSize: 10, fontWeight: '800' as const, textTransform: 'capitalize' as const },
};
