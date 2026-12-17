import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { Card, Message, Page, Title, colors, ui } from '@/lib/ui';

type Measurement = {
  id: string; measured_at: string; source: string; report_path: string | null; report_notes: string | null;
  weight_kg: number | null; height_cm: number | null; bmi: number | null; body_fat_percent: number | null;
  body_fat_mass_kg: number | null; muscle_mass_kg: number | null; skeletal_muscle_mass_kg: number | null;
  total_body_water_l: number | null; protein_kg: number | null; minerals_kg: number | null;
  waist_hip_ratio: number | null; visceral_fat_level: number | null; ecw_tbw_ratio: number | null;
  basal_metabolic_rate_kcal: number | null; inbody_score: number | null; target_weight_kg: number | null;
  weight_control_kg: number | null; fat_control_kg: number | null; muscle_control_kg: number | null;
  segmental_lean_mass: Record<string, unknown> | null; segmental_fat_mass: Record<string, unknown> | null;
};
function Metric({ label, value, unit = '' }: { label: string; value: unknown; unit?: string }) {
  if (value == null || value === '') return null;
  const shown = typeof value === 'number' ? Number(value).toFixed(Number.isInteger(value) ? 0 : 1) : String(value);
  return <View style={styles.metric}><Text style={ui.label}>{label}</Text><Text style={styles.value}>{shown}<Text style={styles.unit}>{unit ? ` ${unit}` : ''}</Text></Text></View>;
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ gap: 10 }}><Text style={styles.sectionTitle}>{title}</Text><View style={styles.metrics}>{children}</View></View>;
}
function Segment({ title, data }: { title: string; data: Record<string, unknown> | null }) {
  const labels: Record<string, string> = { right_arm: 'Right arm', left_arm: 'Left arm', trunk: 'Trunk', right_leg: 'Right leg', left_leg: 'Left leg' };
  if (!data || !Object.keys(data).length) return null;
  return <View style={{ gap: 7 }}><Text style={ui.label}>{title}</Text>{Object.entries(data).map(([key, value]) => <View key={key} style={ui.row}>
    <Text style={ui.muted}>{labels[key] ?? key.replaceAll('_', ' ')}</Text><Text style={styles.segmentValue}>{String(value)} kg</Text>
  </View>)}</View>;
}
export default function InBody() {
  const { session } = useSession(); const [rows, setRows] = useState<Measurement[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [reportError,setReportError]=useState('');
  useEffect(() => { let active = true; async function load() {
    if (!supabase || !session) { setLoading(false); return; }
    const { data: link, error: linkError } = await supabase.from('member_user_links').select('member_id').eq('user_id', session.user.id).is('revoked_at', null).maybeSingle();
    if (linkError) { if (active) { setError(linkError.message); setLoading(false); } return; }
    if (!link) { if (active) setLoading(false); return; }
    const { data, error: queryError } = await supabase.from('inbody_measurements').select('*').eq('member_id', link.member_id).eq('member_visible', true).order('measured_at', { ascending: false }).limit(50);
    if (active) { if (queryError) setError(queryError.message); setRows((data ?? []) as Measurement[]); setLoading(false); }
  } void load();
    const channel = supabase?.channel(`inbody-${session?.user.id}`).on('postgres_changes',{event:'*',schema:'public',table:'inbody_measurements'},()=>void load()).subscribe();
    return () => { active = false; if(channel) void supabase?.removeChannel(channel); };
  }, [session?.user.id]);
  async function openReport(path: string) {
    if (!supabase) return; setReportError('');
    const { data, error: e } = await supabase.storage.from('inbody-reports').createSignedUrl(path, 60);
    if (e || !data?.signedUrl) { setReportError(e?.message ?? 'The private report could not be opened.'); return; }
    await Linking.openURL(data.signedUrl);
  }
  const latest = rows[0], previous = rows[1];
  const comparison = latest && previous ? [
    metricChange('Weight', latest.weight_kg, previous.weight_kg, 'kg'),
    metricChange('Body fat', latest.body_fat_percent, previous.body_fat_percent, ' percentage points'),
    metricChange('Skeletal muscle', latest.skeletal_muscle_mass_kg ?? latest.muscle_mass_kg, previous.skeletal_muscle_mass_kg ?? previous.muscle_mass_kg, 'kg'),
  ].filter(Boolean).join(' · ') : '';
  return <Page><ScrollView horizontal={false} directionalLockEnabled alwaysBounceHorizontal={false} contentContainerStyle={{ gap: 14, paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
    <Title eyebrow="YOUR PROGRESS">InBody results</Title><Text style={ui.muted}>Measurements shared by your gym. Your report may include more or fewer fields depending on the InBody model.</Text>
    {error ? <Message error>{error}</Message> : null}
    {loading ? <Card><Text style={ui.muted}>Loading your results…</Text></Card> : rows.length ? rows.map(row => <Card key={row.id}>
      <View style={ui.row}><View style={{ flex: 1, gap: 4 }}><Text style={ui.strong}>{new Date(row.measured_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</Text><Text style={ui.muted}>{row.source === 'inbody_import' ? 'InBody device/import' : 'Entered by gym staff'}</Text></View><Text style={styles.score}>{row.inbody_score == null ? '' : `${row.inbody_score} pts`}</Text></View>
      {row === latest && comparison ? <View style={styles.comparison}><Text style={styles.comparisonTitle}>Since previous scan</Text><Text style={ui.muted}>{comparison}</Text></View> : null}
      <Section title="Body composition"><Metric label="WEIGHT" value={row.weight_kg} unit="kg"/><Metric label="HEIGHT" value={row.height_cm} unit="cm"/><Metric label="BMI" value={row.bmi}/><Metric label="BODY FAT" value={row.body_fat_percent} unit="%"/><Metric label="FAT MASS" value={row.body_fat_mass_kg} unit="kg"/><Metric label="MUSCLE MASS" value={row.muscle_mass_kg} unit="kg"/><Metric label="SKELETAL MUSCLE" value={row.skeletal_muscle_mass_kg} unit="kg"/><Metric label="BODY WATER" value={row.total_body_water_l} unit="L"/><Metric label="PROTEIN" value={row.protein_kg} unit="kg"/><Metric label="MINERALS" value={row.minerals_kg} unit="kg"/></Section>
      <Section title="Health indicators"><Metric label="WAIST / HIP RATIO" value={row.waist_hip_ratio}/><Metric label="VISCERAL FAT LEVEL" value={row.visceral_fat_level}/><Metric label="ECW / TBW RATIO" value={row.ecw_tbw_ratio}/><Metric label="BASAL METABOLIC RATE" value={row.basal_metabolic_rate_kcal} unit="kcal/day"/></Section>
      <Section title="Weight control"><Metric label="TARGET WEIGHT" value={row.target_weight_kg} unit="kg"/><Metric label="WEIGHT CONTROL" value={row.weight_control_kg} unit="kg"/><Metric label="FAT CONTROL" value={row.fat_control_kg} unit="kg"/><Metric label="MUSCLE CONTROL" value={row.muscle_control_kg} unit="kg"/></Section>
      <Segment title="SEGMENTAL LEAN MASS" data={row.segmental_lean_mass}/><Segment title="SEGMENTAL FAT MASS" data={row.segmental_fat_mass}/>
      {row.report_notes ? <View style={{ gap: 5 }}><Text style={ui.label}>GYM NOTES</Text><Text style={ui.muted}>{row.report_notes}</Text></View> : null}
      {row.report_path ? <Pressable onPress={() => void openReport(row.report_path!)}><Text style={styles.reportLink}>Open private InBody report for 60 seconds ↗</Text></Pressable> : null}
    </Card>) : <Card><Text style={ui.strong}>No shared measurements yet</Text><Text style={ui.muted}>When the gym enters a scan and marks it visible to you, the full report summary will appear here.</Text></Card>}
    {reportError ? <Message error>{reportError}</Message> : null}<Text style={styles.note}>InBody measurements are estimates and are not a medical diagnosis. For interpretation, ask your coach or healthcare professional.</Text>
  </ScrollView></Page>;
}
function metricChange(label: string, current: number | null, prior: number | null, unit: string) {
  if (current == null || prior == null) return '';
  const delta = Number(current) - Number(prior); return `${label} ${delta > 0 ? '+' : ''}${delta.toFixed(1)}${unit}`;
}
const styles = {
  metrics: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 12 },
  metric: { width: '46%' as const, gap: 3, minHeight: 39 },
  value: { color: colors.ink, fontSize: 19, fontWeight: '900' as const },
  unit: { color: colors.muted, fontSize: 10, fontWeight: '700' as const },
  sectionTitle: { color: colors.accent, fontSize: 12, fontWeight: '900' as const, marginTop: 6 },
  score: { color: colors.accent, fontWeight: '900' as const, fontSize: 13 },
  reportLink: { color: colors.accent, fontSize: 12, fontWeight: '900' as const, textDecorationLine: 'underline' as const },
  comparison: { backgroundColor: 'rgba(71,119,77,0.08)', borderRadius: 14, padding: 12, gap: 4 },
  comparisonTitle: { color: colors.accent, fontSize: 12, fontWeight: '900' as const },
  segmentValue: { color: colors.ink, fontWeight: '800' as const, textTransform: 'capitalize' as const },
  note: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: 'center' as const, paddingHorizontal: 8 },
};
