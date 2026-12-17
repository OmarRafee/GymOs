import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
function getBearer(req: Request) {
  const value = req.headers.get('Authorization') ?? '';
  return value.startsWith('Bearer ') ? value.slice(7) : '';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'METHOD_NOT_ALLOWED' });
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const token = getBearer(req);
  if (!url || !anonKey || !serviceKey || !token) return reply(401, { error: 'AUTH_REQUIRED' });

  const caller = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: authData, error: authError } = await caller.auth.getUser(token);
  if (authError || !authData.user) return reply(401, { error: 'AUTH_REQUIRED' });

  const input = await req.json().catch(() => ({}));
  const action = typeof input.action === 'string' ? input.action : '';
  const branchId = typeof input.branch_id === 'string' ? input.branch_id : '';
  const trainerId = typeof input.trainer_id === 'string' ? input.trainer_id : '';
  const displayName = typeof input.display_name === 'string' ? input.display_name.trim().slice(0, 120) : '';
  const bio = typeof input.bio === 'string' ? input.bio.trim().slice(0, 1000) : null;
  const qualifications = typeof input.qualifications === 'string' ? input.qualifications.trim().slice(0, 500) : null;
  const specialties = Array.isArray(input.specialties) ? input.specialties.filter((x: unknown) => typeof x === 'string').slice(0, 12).map((x: string) => x.trim().slice(0, 60)).filter(Boolean) : [];
  if (!['add', 'remove'].includes(action)) return reply(400, { error: 'INVALID_ACTION' });
  if (action === 'add' && (!branchId || !displayName)) return reply(400, { error: 'BRANCH_AND_COACH_NAME_REQUIRED' });
  if (action === 'remove' && !trainerId) return reply(400, { error: 'COACH_ID_REQUIRED' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const targetBranchId = branchId || undefined;
  let organizationId = '';
  if (action === 'add') {
    const { data: branch, error } = await admin.from('branches').select('id,organization_id,is_active').eq('id', branchId).maybeSingle();
    if (error || !branch || !branch.is_active) return reply(404, { error: 'ACTIVE_BRANCH_NOT_FOUND' });
    organizationId = branch.organization_id;
  } else {
    const { data: trainer, error } = await admin.from('trainers').select('id,organization_id,branch_id,status').eq('id', trainerId).maybeSingle();
    if (error || !trainer) return reply(404, { error: 'COACH_NOT_FOUND' });
    organizationId = trainer.organization_id;
  }

  const { data: staff, error: staffError } = await admin.from('organization_users')
    .select('id,role,status').eq('organization_id', organizationId)
    .eq('user_id', authData.user.id).eq('status', 'active').maybeSingle();
  if (staffError || !staff || !['owner', 'manager', 'branch_manager'].includes(staff.role)) {
    return reply(403, { error: 'COACH_MANAGEMENT_PERMISSION_REQUIRED' });
  }

  const scopedBranch = action === 'add' ? targetBranchId : (await admin.from('trainers').select('branch_id').eq('id', trainerId).maybeSingle()).data?.branch_id;
  if (staff.role === 'branch_manager') {
    if (!scopedBranch) return reply(403, { error: 'BRANCH_ACCESS_REQUIRED' });
    const { data: access } = await admin.from('user_branch_access').select('id')
      .eq('organization_user_id', staff.id).eq('organization_id', organizationId).eq('branch_id', scopedBranch).maybeSingle();
    if (!access) return reply(403, { error: 'BRANCH_ACCESS_REQUIRED' });
  }

  if (action === 'add') {
    const { data, error } = await admin.from('trainers').insert({
      organization_id: organizationId, branch_id: branchId, display_name: displayName,
      bio, qualifications, specialties, status: 'active',
    }).select('id,display_name,branch_id,status').single();
    if (error) return reply(error.code === '23505' ? 409 : 400, { error: 'COACH_CREATE_FAILED' });
    return reply(200, { coach: data });
  }

  const { error } = await admin.from('trainers').update({ status: 'inactive' }).eq('id', trainerId).eq('organization_id', organizationId);
  if (error) return reply(400, { error: 'COACH_REMOVE_FAILED' });
  return reply(200, { removed: true, trainer_id: trainerId, note: 'Coach deactivated; class and session history is retained.' });
});