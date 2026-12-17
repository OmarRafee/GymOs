import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Action, Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type Member = { id: string; first_name: string; last_name: string; member_number: string; status: string; home_branch_id: string | null };
type Occupancy = { inside_count: number; capacity: number | null; refreshed_at: string };
type HomeAnnouncement = { id: string; title: string; body: string; branch_id: string | null; ends_at: string | null };

export default function Home() {
  const { session } = useSession();
  const [member, setMember] = useState<Member | null>(null);
  const [gymName, setGymName] = useState('GymOS');
  const [gymLogo, setGymLogo] = useState('');
  const [gymColor, setGymColor] = useState(colors.accent);
  const [updates, setUpdates] = useState<HomeAnnouncement[]>([]);
  const [membership, setMembership] = useState<any>(null);
  const [occupancy, setOccupancy] = useState<Occupancy | null>(null);
  const [allowInvitations, setAllowInvitations] = useState(false);
  const [guestLimit, setGuestLimit] = useState(1);
  const [planGuestAllowance, setPlanGuestAllowance] = useState(0);
  const [planGuestUsed, setPlanGuestUsed] = useState(0);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [visitOn, setVisitOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [inviteMessage, setInviteMessage] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { void load(); }, [session?.user.id]);

  useEffect(() => {
    if (!supabase || !session) return;
    const channel = supabase.channel(`home-updates-${session.user.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'gym_announcements' }, () => void load()).subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [session?.user.id]);

  useEffect(() => {
    const client = supabase;
    const branchId = member?.home_branch_id;
    if (!client || !branchId) return;
    let active = true;
    const refreshOccupancy = async () => {
      const { data } = await client.rpc('get_branch_occupancy', { p_branch_id: branchId });
      if (active) setOccupancy(((data ?? []) as Occupancy[])[0] ?? null);
    };
    void refreshOccupancy();
    const timer = setInterval(() => void refreshOccupancy(), 60_000);
    return () => { active = false; clearInterval(timer); };
  }, [member?.home_branch_id]);

  async function load() {
    if (!supabase || !session) return;
    setError('');
    const { data: link, error: linkError } = await supabase.from('member_user_links')
      .select('member_id').eq('user_id', session.user.id).is('revoked_at', null).maybeSingle();
    if (linkError) { setError(linkError.message); return; }
    if (!link) { setMember(null); setMembership(null); setOccupancy(null); setUpdates([]); return; }

    const { data: row, error: memberError } = await supabase.from('members')
      .select('id,organization_id,first_name,last_name,member_number,status,home_branch_id').eq('id', link.member_id).maybeSingle();
    if (memberError) { setError(memberError.message); return; }
    if (!row) return;
    setMember(row);

    const announcementQuery = supabase.from('gym_announcements').select('id,title,body,branch_id,ends_at').eq('organization_id', row.organization_id).lte('starts_at', new Date().toISOString()).order('starts_at', { ascending: false }).limit(20);
    const [organizationResult, announcementResult] = await Promise.all([
      supabase.from('organizations').select('name,settings').eq('id', row.organization_id).maybeSingle(),
      announcementQuery,
    ]);
    const org = organizationResult.data;
    const settings = (org?.settings ?? {}) as Record<string, unknown>;
    setGymName(String(settings.app_name || org?.name || 'GymOS'));
    setGymLogo(typeof settings.logo_url === 'string' ? settings.logo_url : '');
    setGymColor(typeof settings.primary_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(settings.primary_color) ? settings.primary_color : colors.accent);
    const now = Date.now();
    setUpdates(((announcementResult.data ?? []) as HomeAnnouncement[]).filter(item => (!item.branch_id || item.branch_id === row.home_branch_id) && (!item.ends_at || new Date(item.ends_at).getTime() > now)).slice(0, 2));
    if (organizationResult.error) setError(organizationResult.error.message);
    if (announcementResult.error) setError(announcementResult.error.message);

    const [planResult, occupancyResult, featureResult] = await Promise.all([
      supabase.from('memberships').select('id,status,starts_at,ends_at,freeze_until,membership_plans(name,guest_passes_per_period)')
        .eq('member_id', row.id).eq('status','active').lte('starts_at',new Date().toISOString()).gte('ends_at',new Date().toISOString()).order('ends_at', { ascending: false }).limit(1).maybeSingle(),
      row.home_branch_id
        ? supabase.rpc('get_branch_occupancy', { p_branch_id: row.home_branch_id })
        : Promise.resolve({ data: null, error: null }),
      supabase.from('member_app_features').select('allow_guest_invitations,max_guest_invites_per_day').eq('organization_id', row.organization_id).maybeSingle(),
    ]);
    if (planResult.error) setError(planResult.error.message);
    if (occupancyResult.error) setError(occupancyResult.error.message);
    setMembership(planResult.data);
    const nestedPlan = Array.isArray(planResult.data?.membership_plans) ? planResult.data.membership_plans[0] : planResult.data?.membership_plans;
    const allowance = Number((nestedPlan as { guest_passes_per_period?: number } | null)?.guest_passes_per_period ?? 0);
    setPlanGuestAllowance(allowance);
    if (planResult.data?.id) {
      const { count } = await supabase.from('member_invitations').select('id',{count:'exact',head:true}).eq('membership_id',planResult.data.id).neq('status','cancelled');
      setPlanGuestUsed(count ?? 0);
    } else setPlanGuestUsed(0);
    setOccupancy(((occupancyResult.data ?? []) as Occupancy[])[0] ?? null);
    setAllowInvitations(Boolean(featureResult.data?.allow_guest_invitations));
    setGuestLimit(featureResult.data?.max_guest_invites_per_day ?? 1);
  }

  async function inviteGuest() {
    if (!supabase || !guestName.trim() || (!guestEmail.trim() && !guestPhone.trim())) {
      setInviteMessage('Enter your friend’s name and an email or phone number.'); return;
    }
    setInviteBusy(true); setInviteMessage('');
    const { error: inviteError } = await supabase.rpc('register_member_invitation', {
      p_guest_name: guestName.trim(), p_guest_email: guestEmail.trim() || null,
      p_guest_phone: guestPhone.trim() || null, p_visit_on: visitOn,
    });
    setInviteBusy(false);
    if (inviteError) { setInviteMessage(inviteError.message.includes('DAILY_GUEST_LIMIT_REACHED') ? 'Your daily guest limit has been reached.' : inviteError.message.includes('PLAN_GUEST_LIMIT_REACHED') ? 'Your membership guest allowance has been used.' : inviteError.message.includes('PLAN_DOES_NOT_ALLOW_GUESTS') ? 'Guest passes are not included with your current plan.' : inviteError.message); return; }
    setPlanGuestUsed(value => value + 1);
    setGuestName(''); setGuestEmail(''); setGuestPhone('');
    setInviteMessage('Friend registered. They can check in at the front desk.');
  }

  const occupancyPercent = occupancy?.capacity
    ? Math.max(0, Math.min(100, Math.round((occupancy.inside_count / occupancy.capacity) * 100)))
    : null;
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const expiry = membership?.ends_at ? new Date(membership.ends_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not available';

  return <Page safeTop><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} contentContainerStyle={{ gap: 13, paddingBottom: 112 }} showsVerticalScrollIndicator={false}>
    <View style={styles.topbar}>
      <View style={styles.brandRow}>{gymLogo ? <Image source={{ uri: gymLogo }} style={styles.gymLogo}/> : null}<Text style={[styles.brand,{color:gymColor}]}>{gymName}</Text></View>
      <View style={styles.avatar}><Text style={styles.avatarText}>{member ? member.first_name.slice(0, 1).toUpperCase() : 'G'}</Text></View>
    </View>
    <Text style={ui.muted}>YOUR TRAINING STARTS HERE</Text>
    <Title>{member ? `${greeting}, ${member.first_name}` : 'Welcome to GymOS'}</Title>
    {updates.map(update => <Card key={update.id} dark><Text style={ui.label}>FROM {gymName.toUpperCase()}</Text><Text style={styles.sectionTitle}>{update.title}</Text><Text style={ui.muted}>{update.body}</Text>{update.ends_at ? <Text style={styles.updateExpiry}>Shown until {new Date(update.ends_at).toLocaleString()}</Text> : null}</Card>)}
    {error ? <Message error>{error}</Message> : null}

    {!member ? <Card>
      <Text style={ui.strong}>Connect your membership</Text>
      <Text style={ui.muted}>Link your club account to see your membership, occupancy and member services.</Text>
      <Link href="/link-member" asChild><Action title="Link membership" onPress={() => {}} /></Link>
    </Card> : <>
      <Card dark>
        <View style={ui.row}>
          <Text style={ui.label}>YOUR GYM RIGHT NOW</Text>
          <Text style={styles.openStatus}>{occupancy ? 'LAST REPORTED' : 'NO LIVE DATA'}</Text>
        </View>
        <Text style={styles.bigNumber}>{occupancyPercent === null ? '—' : `${occupancyPercent}%`} <Text style={styles.capacityText}>of capacity</Text></Text>
        <View style={styles.meter}><View style={[styles.meterFill, { width: `${occupancyPercent ?? 0}%` }]} /></View>
        <View style={ui.row}>
          <Text style={ui.muted}>{occupancy?.refreshed_at ? `Live · updated ${new Date(occupancy.refreshed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Live occupancy is not available yet'}</Text>
          <Text style={styles.limeText}>{occupancyPercent === null ? 'Awaiting data' : 'CAPACITY USED'}</Text>
        </View>
        <Text style={ui.muted}>Each check-in counts for 90 minutes. No sign-out is needed.</Text>
      </Card>

      <View style={styles.grid}>
        <Card>
          <Text style={ui.label}>MEMBERSHIP</Text>
          <Text style={styles.statValue}>{membership?.status ?? member.status ?? '—'}</Text>
          <Text style={ui.muted}>Ends {expiry}</Text>
        </Card>
        <Card>
          <Text style={ui.label}>MEMBER ID</Text>
          <Text style={styles.statValue}>#{member.member_number}</Text>
          <Text style={ui.muted}>Your club account</Text>
        </Card>
      </View>

      {allowInvitations && planGuestAllowance > 0 ? <Card>
        <Text style={ui.label}>BRING A FRIEND</Text><Text style={styles.sectionTitle}>Register a guest</Text>
        <Text style={ui.muted}>Your plan includes {planGuestAllowance} guest passes. {Math.max(0,planGuestAllowance-planGuestUsed)} remain. Daily gym limit: {guestLimit}.</Text>
        <TextInput value={guestName} onChangeText={setGuestName} placeholder="Friend’s full name" placeholderTextColor="#718398" style={styles.guestInput} />
        <TextInput value={guestEmail} onChangeText={setGuestEmail} keyboardType="email-address" autoCapitalize="none" placeholder="Email (or enter phone below)" placeholderTextColor="#718398" style={styles.guestInput} />
        <TextInput value={guestPhone} onChangeText={setGuestPhone} keyboardType="phone-pad" placeholder="Phone (or enter email above)" placeholderTextColor="#718398" style={styles.guestInput} />
        <TextInput value={visitOn} onChangeText={setVisitOn} placeholder="Visit date · YYYY-MM-DD" placeholderTextColor="#718398" style={styles.guestInput} />
        {inviteMessage ? <Message error={inviteMessage.includes('limit') || inviteMessage.includes('Enter')}>{inviteMessage}</Message> : null}
        <Action title={inviteBusy ? 'Registering…' : 'Invite friend'} onPress={() => void inviteGuest()} disabled={inviteBusy || planGuestUsed >= planGuestAllowance} />
      </Card> : null}

      <View style={ui.row}><Text style={styles.sectionTitle}>QUICK ACCESS</Text><Text style={styles.limeText}>MEMBER SERVICES</Text></View>
      <View style={styles.grid}>
        <Link href="/(tabs)/card" asChild><Pressable style={styles.quickTile}><Text style={styles.quickIcon}>▣</Text><Text style={styles.quickTitle}>Digital pass</Text><Text style={ui.muted}>Your member QR card</Text></Pressable></Link>
        <Link href="/inbody" asChild><Pressable style={styles.quickTile}><Text style={styles.quickIcon}>◉</Text><Text style={styles.quickTitle}>Body progress</Text><Text style={ui.muted}>InBody measurements</Text></Pressable></Link>
      </View>

      <View style={styles.grid}>
        <Link href="/announcements" asChild><Pressable style={styles.quickTile}><Text style={styles.quickIcon}>◉</Text><Text style={styles.quickTitle}>Gym updates</Text><Text style={ui.muted}>News and schedule changes</Text></Pressable></Link>
        <Link href="/goals" asChild><Pressable style={styles.quickTile}><Text style={styles.quickIcon}>◎</Text><Text style={styles.quickTitle}>My goals</Text><Text style={ui.muted}>Targets and progress</Text></Pressable></Link>
      </View>
      <View style={styles.grid}>
        <Link href="/guest-history" asChild><Pressable style={styles.quickTile}><Text style={styles.quickIcon}>♧</Text><Text style={styles.quickTitle}>Guest history</Text><Text style={ui.muted}>Your registered friends</Text></Pressable></Link>
        <Link href="/feedback" asChild><Pressable style={styles.quickTile}><Text style={styles.quickIcon}>✎</Text><Text style={styles.quickTitle}>Share feedback</Text><Text style={ui.muted}>Message the gym team</Text></Pressable></Link>
      </View>

      <View style={ui.row}><Text style={styles.sectionTitle}>UP NEXT</Text></View>
      <Card>
        <View style={ui.row}><View style={styles.classIcon}><Text style={styles.quickIcon}>▦</Text></View><View style={{ flex: 1, gap: 4 }}><Text style={ui.strong}>Explore gym classes</Text><Text style={ui.muted}>Browse sessions and reserve your spot</Text></View></View>
        <Link href="/(tabs)/classes" asChild><Action title="Explore classes" onPress={() => {}} secondary /></Link>
      </Card>
    </>}
    <Text style={styles.footer}>GYMOS · TRAIN WITH PURPOSE</Text>
  </ScrollView></Page>;
}

const styles = {
  topbar: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, marginTop: 4, marginBottom: 4 },
  brandRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 9 }, gymLogo: { width: 34, height: 34, borderRadius: 10, resizeMode: 'cover' as const, backgroundColor: '#fff' },
  brand: { color: colors.ink, fontSize: 21, fontWeight: '900' as const, letterSpacing: -0.8 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#e0eedb', alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1, borderColor: '#c8ddc8' },
  avatarText: { color: colors.accent, fontSize: 15, fontWeight: '900' as const },
  openStatus: { color: colors.accent, fontSize: 10, fontWeight: '900' as const },
  bigNumber: { color: colors.ink, fontSize: 38, fontWeight: '900' as const, letterSpacing: -1.5 },
  capacityText: { color: colors.muted, fontSize: 14, fontWeight: '600' as const, letterSpacing: 0 },
  meter: { height: 8, backgroundColor: '#dce8de', borderRadius: 10, overflow: 'hidden' as const },
  meterFill: { height: '100%' as const, borderRadius: 10, backgroundColor: colors.accent },
  limeText: { color: colors.accent, fontSize: 11, fontWeight: '800' as const },
  grid: { flexDirection: 'row' as const, gap: 11 },
  statValue: { color: colors.ink, fontSize: 21, fontWeight: '900' as const, textTransform: 'capitalize' as const },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: '900' as const, letterSpacing: 0.3 },
  quickTile: { flex: 1, minHeight: 118, backgroundColor: 'rgba(255,255,255,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.94)', borderRadius: 19, padding: 15, gap: 6 },
  quickIcon: { color: colors.accent, fontSize: 23, fontWeight: '800' as const },
  quickTitle: { color: colors.ink, fontSize: 13, fontWeight: '900' as const },
  classIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#e4eee3', alignItems: 'center' as const, justifyContent: 'center' as const },
  guestInput: { height: 46, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.88)', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, color: colors.ink, fontSize: 13 },
  footer: { color: colors.muted, fontSize: 9, fontWeight: '800' as const, letterSpacing: 1.4, textAlign: 'center' as const, marginTop: 8 },
  updateExpiry: { color: colors.muted, fontSize: 10, fontWeight: '700' as const },
};
