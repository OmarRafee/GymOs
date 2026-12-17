import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
function bearer(req: Request) {
  const value = req.headers.get('Authorization') ?? '';
  return value.startsWith('Bearer ') ? value.slice(7) : '';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'METHOD_NOT_ALLOWED' });

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const token = bearer(req);
  if (!url || !anonKey || !serviceKey || !token) return reply(401, { error: 'AUTH_REQUIRED' });

  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) return reply(401, { error: 'AUTH_REQUIRED' });

  const input = await req.json().catch(() => ({}));
  const memberId = typeof input.member_id === 'string' ? input.member_id : '';
  if (!memberId) return reply(400, { error: 'MEMBER_ID_REQUIRED' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: member } = await admin.from('members')
    .select('id,organization_id,home_branch_id')
    .eq('id', memberId)
    .maybeSingle();
  if (!member) return reply(404, { error: 'MEMBER_NOT_FOUND' });

  const { data: staff } = await admin.from('organization_users')
    .select('id,role,status')
    .eq('organization_id', member.organization_id)
    .eq('user_id', callerData.user.id)
    .eq('status', 'active')
    .maybeSingle();

  if (!staff || !['owner', 'manager', 'branch_manager'].includes(staff.role)) {
    return reply(403, { error: 'MANAGER_PERMISSION_REQUIRED' });
  }

  if (staff.role === 'branch_manager') {
    if (!member.home_branch_id) return reply(403, { error: 'BRANCH_ACCESS_REQUIRED' });
    const { data: access } = await admin.from('user_branch_access')
      .select('id')
      .eq('organization_user_id', staff.id)
      .eq('organization_id', member.organization_id)
      .eq('branch_id', member.home_branch_id)
      .maybeSingle();
    if (!access) return reply(403, { error: 'BRANCH_ACCESS_REQUIRED' });
  }

  const { data: link } = await admin.from('member_user_links')
    .select('user_id')
    .eq('organization_id', member.organization_id)
    .eq('member_id', member.id)
    .is('revoked_at', null)
    .maybeSingle();
  if (!link?.user_id) return reply(409, { error: 'MEMBER_ACCOUNT_NOT_LINKED' });

  const { data: authData, error: authError } = await admin.auth.admin.getUserById(link.user_id);
  if (authError || !authData.user?.email) {
    return reply(409, { error: 'MEMBER_ACCOUNT_HAS_NO_EMAIL', message: 'This member signs in using a phone number. A password reset email is not available until an email is added and verified.' });
  }

  const resetClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const { error: resetError } = await resetClient.auth.resetPasswordForEmail(authData.user.email, {
    redirectTo: 'gymos://reset-password',
  });
  if (resetError) return reply(502, { error: 'RESET_EMAIL_SEND_FAILED', message: resetError.message });

  return reply(200, { sent: true, message: 'Password reset instructions have been sent to the member email on their GymOS account.' });
});
