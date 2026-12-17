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
function digits(value: string) { return value.replace(/[^0-9]/g, ''); }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply(405, { error: 'METHOD_NOT_ALLOWED' });

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const token = bearer(req);
  if (!url || !anonKey || !serviceKey || !token) return reply(401, { error: 'AUTH_REQUIRED' });

  const auth = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: authData, error: authError } = await auth.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) return reply(401, { error: 'AUTH_REQUIRED' });

  // getUser validates the JWT signature. The signed AMR claim proves a recent OTP or magic-link challenge.
  let claims: Record<string, unknown> = {};
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    claims = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
  } catch {
    return reply(401, { error: 'INVALID_SESSION' });
  }
  const amr = Array.isArray(claims.amr) ? claims.amr as { method?: string; timestamp?: number }[] : [];
  const nowSeconds = Math.floor(Date.now() / 1000);
  const recentVerifiedChallenge = amr.some(item =>
    ['otp', 'magiclink'].includes(String(item.method)) &&
    typeof item.timestamp === 'number' &&
    item.timestamp <= nowSeconds + 30 &&
    nowSeconds - item.timestamp <= 10 * 60
  );
  if (!recentVerifiedChallenge) return reply(403, { error: 'RECENT_CONTACT_OTP_REQUIRED' });
  const sessionId = typeof claims.session_id === 'string' ? claims.session_id : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
    return reply(401, { error: 'INVALID_SESSION_ID' });
  }

  const email = user.email_confirmed_at && user.email ? user.email.trim().toLowerCase() : '';
  const phone = user.phone_confirmed_at && user.phone ? digits(user.phone) : '';
  if (!email && !phone) return reply(403, { error: 'VERIFIED_EMAIL_OR_PHONE_REQUIRED' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const matches = new Map<string, { id: string; organization_id: string; status: string }>();
  if (email) {
    const { data, error } = await admin.from('members').select('id,organization_id,status')
      .eq('email_normalized', email).limit(3);
    if (error) return reply(500, { error: 'MEMBER_LOOKUP_FAILED' });
    for (const row of data ?? []) matches.set(row.id, row);
  }
  if (phone) {
    const { data, error } = await admin.from('members').select('id,organization_id,status')
      .eq('phone_normalized', phone).limit(3);
    if (error) return reply(500, { error: 'MEMBER_LOOKUP_FAILED' });
    for (const row of data ?? []) matches.set(row.id, row);
  }
  if (matches.size === 0) return reply(404, { error: 'NO_MEMBER_MATCH' });
  if (matches.size !== 1) return reply(409, { error: 'CONTACTS_MATCH_DIFFERENT_MEMBER_RECORDS' });

  const member = [...matches.values()][0];
  if (member.status !== 'active') return reply(403, { error: 'MEMBER_NOT_ACTIVE' });

  const method = email && phone ? 'verified_email_and_phone' : email ? 'verified_email_otp' : 'verified_phone_otp';

  const { data: links, error: linkError } = await admin.from('member_user_links')
    .select('id,member_id,user_id').eq('organization_id', member.organization_id).is('revoked_at', null)
    .or(`member_id.eq.${member.id},user_id.eq.${user.id}`).limit(2);
  if (linkError) return reply(500, { error: 'LINK_STATUS_CHECK_FAILED' });
  if (links?.length) {
    const existing = links.find(row => row.member_id === member.id && row.user_id === user.id);
    if (existing && links.length === 1) {
      const { error: sessionUpdateError } = await admin.from('member_user_links')
        .update({ active_session_id: sessionId, verified_at: new Date().toISOString(), link_method: method })
        .eq('id', existing.id);
      if (sessionUpdateError) return reply(500, { error: 'SESSION_BINDING_FAILED' });
      return reply(200, { linked: true, already_linked: true, single_session: true });
    }
    return reply(409, { error: 'MEMBER_OR_ACCOUNT_ALREADY_LINKED' });
  }

  const { error: insertError } = await admin.from('member_user_links').insert({
    organization_id: member.organization_id,
    member_id: member.id,
    user_id: user.id,
    active_session_id: sessionId,
    verified_at: new Date().toISOString(),
    link_method: method,
  });
  if (insertError) {
    if (insertError.code === '23505') return reply(409, { error: 'MEMBER_OR_ACCOUNT_ALREADY_LINKED' });
    return reply(500, { error: 'MEMBER_LINK_CREATE_FAILED' });
  }

  return reply(200, { linked: true, already_linked: false });
});