import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type PassMode = 'qr' | 'nfc' | 'both';
type Snapshot = { members: number; activePlans: number; upcomingClasses: number };
type Plan = { id: string; name: string; duration_days: number; price_minor: number; currency: string; guest_passes_per_period: number; freeze_days_per_period: number };
type GymChoice = { id: string; name: string };

export default function Admin() {
  const { session } = useSession();
  const [organizationId, setOrganizationId] = useState('');
  const [gyms, setGyms] = useState<GymChoice[]>([]);
  const [organizationSettings, setOrganizationSettings] = useState<Record<string, unknown>>({});
  const [isOwner, setIsOwner] = useState(false);
  const [passMode, setPassMode] = useState<PassMode>('qr');
  const [guestEnabled, setGuestEnabled] = useState(false);
  const [guestLimit, setGuestLimit] = useState(1);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [snapshot, setSnapshot] = useState<Snapshot>({ members: 0, activePlans: 0, upcomingClasses: 0 });
  const [plans, setPlans] = useState<Plan[]>([]);
  const [branch, setBranch] = useState<{ id: string; name: string; capacity: number | null } | null>(null);
  const [announcement, setAnnouncement] = useState({ title: '', body: '' });
  const [announcementLifetime, setAnnouncementLifetime] = useState('24');
  const [gymProfile, setGymProfile] = useState({ name: '', appName: '', logoUrl: '', primaryColor: '#47774d' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { void load(); }, [session?.user.id, organizationId]);

  async function load() {
    if (!supabase || !session) return;
    const { data: roleRows } = await supabase.from('organization_users').select('organization_id,organizations(name)')
      .eq('user_id', session.user.id).eq('role', 'owner').eq('status', 'active');
    const roleAssignments = (roleRows ?? []) as unknown as Array<{ organization_id: string; organizations: { name: string } | { name: string }[] | null }>;
    const available: GymChoice[] = roleAssignments.map(row => ({ id: row.organization_id, name: (Array.isArray(row.organizations) ? row.organizations[0]?.name : row.organizations?.name) ?? 'Gym' }));
    setGyms(available);
    if (!available.length) { setIsOwner(false); return; }
    setIsOwner(true);
    const orgId = available.some(gym => gym.id === organizationId) ? organizationId : available[0].id;
    if (organizationId !== orgId) setOrganizationId(orgId);
    const [feature, members, activePlans, upcoming, planRows, branchRows, organization] = await Promise.all([
      supabase.from('member_app_features').select('member_pass_mode,allow_guest_invitations,max_guest_invites_per_day').eq('organization_id', orgId).maybeSingle(),
      supabase.from('members').select('id', { count: 'exact', head: true }).eq('organization_id', orgId),
      supabase.from('membership_plans').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('is_active', true),
      supabase.from('classes').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).eq('status', 'scheduled').gte('starts_at', new Date().toISOString()),
      supabase.from('membership_plans').select('id,name,duration_days,price_minor,currency,guest_passes_per_period,freeze_days_per_period').eq('organization_id',orgId).eq('is_active',true).order('price_minor'),
      supabase.from('branches').select('id,name,capacity').eq('organization_id',orgId).eq('is_active',true).order('name').limit(1),
      supabase.from('organizations').select('name,settings').eq('id',orgId).maybeSingle(),
    ]);
    setPassMode((feature.data?.member_pass_mode ?? 'qr') as PassMode);
    setGuestEnabled(Boolean(feature.data?.allow_guest_invitations));
    setGuestLimit(feature.data?.max_guest_invites_per_day ?? 1);
    setSnapshot({ members: members.count ?? 0, activePlans: activePlans.count ?? 0, upcomingClasses: upcoming.count ?? 0 });
    setPlans((planRows.data ?? []) as Plan[]); setBranch(branchRows.data?.[0] ?? null);
    const settings = (organization.data?.settings ?? {}) as Record<string, unknown>;
    setOrganizationSettings(settings);
    setGymProfile({ name: organization.data?.name ?? '', appName: String(settings.app_name ?? ''), logoUrl: String(settings.logo_url ?? ''), primaryColor: String(settings.primary_color ?? '#47774d') });
  }

  async function saveSettings() {
    if (!supabase || !organizationId) return;
    setBusy(true); setMessage(''); setError(false);
    const { error: saveError } = await supabase.from('member_app_features').upsert({
      organization_id: organizationId, member_pass_mode: passMode,
      allow_guest_invitations: guestEnabled, max_guest_invites_per_day: guestLimit,
    }, { onConflict: 'organization_id' });
    setBusy(false); setError(Boolean(saveError));
    setMessage(saveError?.message ?? 'Gym options saved.');
  }

  async function addAdmin() {
    if (!supabase || !organizationId || !newAdminEmail.trim()) return;
    setBusy(true); setMessage(''); setError(false);
    const { error: grantError } = await supabase.rpc('grant_gym_admin', { p_organization_id: organizationId, p_email: newAdminEmail.trim() });
    setBusy(false); setError(Boolean(grantError));
    setMessage(grantError ? (grantError.message.includes('ACCOUNT_NOT_FOUND') ? 'That email needs to create a GymOS login first.' : grantError.message) : 'Owner access granted to the existing account.');
    if (!grantError) setNewAdminEmail('');
  }

  async function savePlan(plan: Plan) {
    if (!supabase) return; setBusy(true); setMessage(''); setError(false);
    const { error: e } = await supabase.from('membership_plans').update({ price_minor: plan.price_minor, guest_passes_per_period: plan.guest_passes_per_period, freeze_days_per_period: plan.freeze_days_per_period }).eq('id', plan.id);
    setBusy(false); setError(Boolean(e)); setMessage(e?.message ?? `${plan.name} saved.`);
  }
  async function saveCapacity() {
    if (!supabase || !branch?.capacity) return; setBusy(true);
    const { error: e } = await supabase.from('branches').update({ capacity: branch.capacity }).eq('id', branch.id);
    setBusy(false); setError(Boolean(e)); setMessage(e?.message ?? `${branch.name} capacity saved.`);
  }
  async function publishAnnouncement() {
    if (!supabase || !organizationId || !announcement.title.trim() || !announcement.body.trim()) return;
    const hours = Number(announcementLifetime);
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) { setError(true); setMessage('Choose a display time from 1 hour to 30 days.'); return; }
    setBusy(true); const { error: e } = await supabase.from('gym_announcements').insert({ organization_id: organizationId, title: announcement.title.trim(), body: announcement.body.trim(), created_by: session?.user.id, ends_at: new Date(Date.now() + hours * 60 * 60 * 1000).toISOString() });
    setBusy(false); setError(Boolean(e)); setMessage(e?.message ?? 'Announcement published to member apps.'); if (!e) setAnnouncement({ title: '', body: '' });
  }
  async function saveGymProfile() {
    if (!supabase || !organizationId || !gymProfile.name.trim()) return;
    setBusy(true); setMessage(''); setError(false);
    const settings = { ...organizationSettings, app_name: gymProfile.appName.trim() || gymProfile.name.trim(), logo_url: gymProfile.logoUrl.trim() || null, primary_color: /^#[0-9a-fA-F]{6}$/.test(gymProfile.primaryColor) ? gymProfile.primaryColor : '#47774d' };
    const { error: e } = await supabase.from('organizations').update({ name: gymProfile.name.trim(), settings, updated_at: new Date().toISOString() }).eq('id', organizationId);
    if (!e) setOrganizationSettings(settings);
    setBusy(false); setError(Boolean(e)); setMessage(e?.message ?? 'Gym identity saved. Each future gym can have its own identity.');
  }

  return <Page safeTop><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} contentContainerStyle={{ gap: 14, paddingBottom: 116 }}>
    <Title eyebrow="OWNER WORKSPACE">Gym admin</Title>
    <Text style={ui.muted}>Member tabs stay available. This tab appears only for gym owners.</Text>
    {!isOwner ? <Card><Text style={ui.strong}>Admin access required</Text><Text style={ui.muted}>Only an active gym owner can open this area.</Text></Card> : <>
      {message ? <Message error={error}>{message}</Message> : null}
      <View style={{ flexDirection: 'row', gap: 9 }}>
        <Card><Text style={ui.label}>MEMBERS</Text><Text style={styles.stat}>{snapshot.members}</Text></Card>
        <Card><Text style={ui.label}>LIVE PLANS</Text><Text style={styles.stat}>{snapshot.activePlans}</Text></Card>
        <Card><Text style={ui.label}>UPCOMING CLASSES</Text><Text style={styles.stat}>{snapshot.upcomingClasses}</Text></Card>
      </View>
      {gyms.length > 1 ? <Card><Text style={ui.strong}>Manage gym</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{gyms.map(gym=><Pressable key={gym.id} onPress={()=>setOrganizationId(gym.id)} style={[styles.choice,organizationId===gym.id&&styles.selected]}><Text style={styles.choiceText}>{gym.name}</Text></Pressable>)}</View></Card> : null}
      <Card><Text style={ui.strong}>Member entry pass</Text><Text style={ui.muted}>Choose the mode supported by your gym access system.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>{(['qr', 'nfc', 'both'] as PassMode[]).map(mode => <Pressable key={mode} onPress={() => setPassMode(mode)} style={[styles.choice, passMode === mode && styles.selected]}><Text style={styles.choiceText}>{mode.toUpperCase()}</Text></Pressable>)}</View>
        {passMode !== 'qr' ? <Text style={ui.muted}>NFC needs a compatible reader and a native iOS build. QR is available in Expo Go.</Text> : null}
      </Card>
      <Card><Text style={ui.strong}>Gym identity</Text><Text style={ui.muted}>Set this gym’s name and branding independently from other gyms.</Text>
        <TextInput value={gymProfile.name} onChangeText={name => setGymProfile(value => ({...value,name}))} placeholder="Gym name" style={styles.input}/>
        <TextInput value={gymProfile.appName} onChangeText={appName => setGymProfile(value => ({...value,appName}))} placeholder="Member app display name" style={styles.input}/>
        <TextInput value={gymProfile.logoUrl} onChangeText={logoUrl => setGymProfile(value => ({...value,logoUrl}))} autoCapitalize="none" placeholder="Logo image URL (optional)" style={styles.input}/>
        <TextInput value={gymProfile.primaryColor} onChangeText={primaryColor => setGymProfile(value => ({...value,primaryColor}))} autoCapitalize="none" placeholder="Brand color e.g. #47774d" style={styles.input}/>
        <Action title={busy ? 'Saving…' : 'Save gym identity'} onPress={() => void saveGymProfile()} disabled={busy}/>
      </Card>
      <Card><Text style={ui.strong}>Guest invitations</Text>
        <Pressable onPress={() => setGuestEnabled(value => !value)} style={styles.toggle}><Text style={ui.muted}>Allow members to invite guests</Text><Text style={styles.choiceText}>{guestEnabled ? 'ON' : 'OFF'}</Text></Pressable>
        <TextInput value={String(guestLimit)} onChangeText={value => setGuestLimit(Math.max(1, Number(value) || 1))} keyboardType="number-pad" placeholder="Daily guest limit" style={styles.input} />
      </Card>
      <Action title={busy ? 'Saving…' : 'Save gym settings'} onPress={() => void saveSettings()} disabled={busy} />
      <Card><Text style={ui.strong}>Add another gym admin</Text><Text style={ui.muted}>Enter an email for an existing GymOS account. Only an owner can grant owner access.</Text>
        <TextInput value={newAdminEmail} onChangeText={setNewAdminEmail} keyboardType="email-address" autoCapitalize="none" placeholder="admin@example.com" style={styles.input} />
        <Action title={busy ? 'Updating…' : 'Grant owner access'} onPress={() => void addAdmin()} disabled={busy || !newAdminEmail.trim()} secondary />
      </Card>
      <Card><Text style={ui.strong}>Branch capacity</Text><Text style={ui.muted}>Occupancy percentage uses this location’s configured maximum.</Text>
        {branch ? <><Text style={ui.label}>{branch.name.toUpperCase()} · PEOPLE</Text><TextInput value={String(branch.capacity ?? '')} onChangeText={value => setBranch({ ...branch, capacity: Number(value) || null })} keyboardType="number-pad" style={styles.input}/><Action title={busy ? 'Saving…' : 'Save capacity'} onPress={() => void saveCapacity()} disabled={busy || !branch.capacity} secondary/></> : <Text style={ui.muted}>No active branch available.</Text>}
      </Card>
      <Card><Text style={ui.strong}>Plan prices and rules</Text><Text style={ui.muted}>Update live prices, guest passes per plan, and freeze day allowances.</Text>
        {plans.map(plan => <View key={plan.id} style={styles.planBox}><Text style={ui.strong}>{plan.name} · {plan.duration_days} days</Text><View style={styles.planFields}><View style={{flex:1}}><Text style={ui.label}>PRICE · {plan.currency}</Text><TextInput value={(plan.price_minor/100).toFixed(0)} onChangeText={value => setPlans(rows => rows.map(row => row.id===plan.id ? {...row,price_minor:Math.max(0,Math.round(Number(value||0)*100))} : row))} keyboardType="number-pad" style={styles.input}/></View><View style={{flex:1}}><Text style={ui.label}>GUESTS</Text><TextInput value={String(plan.guest_passes_per_period)} onChangeText={value => setPlans(rows => rows.map(row => row.id===plan.id ? {...row,guest_passes_per_period:Math.max(0,Number(value)||0)} : row))} keyboardType="number-pad" style={styles.input}/></View><View style={{flex:1}}><Text style={ui.label}>FREEZE DAYS</Text><TextInput value={String(plan.freeze_days_per_period)} onChangeText={value => setPlans(rows => rows.map(row => row.id===plan.id ? {...row,freeze_days_per_period:Math.max(0,Number(value)||0)} : row))} keyboardType="number-pad" style={styles.input}/></View></View><Action title={busy ? 'Saving…' : 'Save plan'} onPress={() => void savePlan(plan)} disabled={busy} secondary/></View>)}
      </Card>
      <Card><Text style={ui.strong}>Post a gym update</Text><TextInput value={announcement.title} onChangeText={title => setAnnouncement(current => ({ ...current, title }))} maxLength={120} placeholder="Announcement title" style={styles.input}/><TextInput value={announcement.body} onChangeText={body => setAnnouncement(current => ({ ...current, body }))} maxLength={4000} multiline placeholder="Message for members" style={[styles.input,{height:100,paddingTop:12,textAlignVertical:'top'}]}/><Text style={ui.label}>SHOW FOR</Text><View style={{flexDirection:'row',gap:7}}>{[['6','6 hours'],['24','1 day'],['72','3 days'],['168','7 days']].map(([hours,label])=><Pressable key={hours} onPress={()=>setAnnouncementLifetime(hours)} style={[styles.choice,announcementLifetime===hours&&styles.selected]}><Text style={styles.choiceText}>{label}</Text></Pressable>)}</View><Action title={busy ? 'Publishing…' : 'Publish update'} onPress={() => void publishAnnouncement()} disabled={busy || !announcement.title.trim() || !announcement.body.trim()} secondary/></Card>
      <Card><Text style={ui.strong}>Manage the gym</Text><Text style={ui.muted}>Use the local admin dashboard for member records, live attendance, class scheduling, full InBody entries, and guest management.</Text></Card>
    </>}
  </ScrollView></Page>;
}

const styles = {
  stat: { color: colors.ink, fontSize: 22, fontWeight: '900' as const, marginTop: 6 },
  choice: { flex: 1, alignItems: 'center' as const, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: 'rgba(255,255,255,0.7)' },
  selected: { borderColor: colors.accent, backgroundColor: 'rgba(200,241,105,0.4)' },
  choiceText: { color: colors.accent, fontSize: 12, fontWeight: '900' as const },
  toggle: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, paddingVertical: 10 },
  input: { height: 46, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, color: colors.ink, fontSize: 14 },
  planBox: { gap: 8, paddingTop: 12, marginTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  planFields: { flexDirection: 'row' as const, gap: 7 },
};
