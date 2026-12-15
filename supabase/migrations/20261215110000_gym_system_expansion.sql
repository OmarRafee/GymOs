-- Gym configured features, richer InBody reporting and member goals.
-- All body measurements are optional because reports differ by InBody model.
alter table public.inbody_measurements
  add column if not exists height_cm numeric(5,1) check (height_cm is null or height_cm between 50 and 260),
  add column if not exists bmi numeric(5,2) check (bmi is null or bmi between 5 and 100),
  add column if not exists total_body_water_l numeric(6,2) check (total_body_water_l is null or total_body_water_l > 0),
  add column if not exists protein_kg numeric(6,2) check (protein_kg is null or protein_kg > 0),
  add column if not exists minerals_kg numeric(6,2) check (minerals_kg is null or minerals_kg > 0),
  add column if not exists body_fat_mass_kg numeric(6,2) check (body_fat_mass_kg is null or body_fat_mass_kg >= 0),
  add column if not exists skeletal_muscle_mass_kg numeric(6,2) check (skeletal_muscle_mass_kg is null or skeletal_muscle_mass_kg > 0),
  add column if not exists waist_hip_ratio numeric(5,3) check (waist_hip_ratio is null or waist_hip_ratio > 0),
  add column if not exists visceral_fat_level integer check (visceral_fat_level is null or visceral_fat_level between 1 and 30),
  add column if not exists ecw_tbw_ratio numeric(5,3) check (ecw_tbw_ratio is null or ecw_tbw_ratio > 0),
  add column if not exists basal_metabolic_rate_kcal integer check (basal_metabolic_rate_kcal is null or basal_metabolic_rate_kcal > 0),
  add column if not exists inbody_score integer check (inbody_score is null or inbody_score between 0 and 100),
  add column if not exists target_weight_kg numeric(6,2) check (target_weight_kg is null or target_weight_kg > 0),
  add column if not exists weight_control_kg numeric(6,2),
  add column if not exists fat_control_kg numeric(6,2),
  add column if not exists muscle_control_kg numeric(6,2),
  add column if not exists segmental_lean_mass jsonb not null default '{}'::jsonb,
  add column if not exists segmental_fat_mass jsonb not null default '{}'::jsonb,
  add column if not exists report_notes text;

alter table public.membership_plans
  add column if not exists guest_passes_per_period integer not null default 0 check (guest_passes_per_period between 0 and 100),
  add column if not exists freeze_days_per_period integer not null default 0 check (freeze_days_per_period between 0 and 365);

-- Keep the pilot examples consistent with the new plan rules.
update public.membership_plans set guest_passes_per_period=1,freeze_days_per_period=7
  where name='Monthly Flex' and guest_passes_per_period=0;
update public.membership_plans set guest_passes_per_period=3,freeze_days_per_period=14
  where name='Quarterly' and guest_passes_per_period=0;
update public.membership_plans set guest_passes_per_period=12,freeze_days_per_period=30
  where name='Annual' and guest_passes_per_period=0;

alter table public.member_invitations
  add column if not exists membership_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='member_invitations_membership_fk') then
    alter table public.member_invitations add constraint member_invitations_membership_fk
      foreign key (organization_id,membership_id) references public.memberships(organization_id,id) on delete restrict;
  end if;
end $$;
update public.member_invitations i set membership_id=(
  select ms.id from public.memberships ms
  where ms.organization_id=i.organization_id and ms.member_id=i.member_id
    and ms.starts_at::date <= i.visit_on and ms.ends_at::date >= i.visit_on
  order by ms.ends_at desc limit 1
) where i.membership_id is null;

-- Personal targets belong to one linked member and remain private under RLS.
create table if not exists public.member_goals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  member_id uuid not null,
  title text not null check (length(trim(title)) between 2 and 100),
  goal_type text not null check (goal_type in ('weight','attendance','strength','custom')),
  target_value numeric(10,2),
  current_value numeric(10,2),
  unit text not null default '',
  starts_on date not null default current_date,
  target_date date,
  status text not null default 'active' check (status in ('active','completed','paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id,member_id) references public.members(organization_id,id) on delete cascade,
  check (target_date is null or target_date >= starts_on),
  check (target_value is null or target_value >= 0),
  check (current_value is null or current_value >= 0)
);
create index if not exists member_goals_member_idx on public.member_goals(member_id,status,created_at desc);
alter table public.member_goals enable row level security;
grant select,insert,update,delete on public.member_goals to authenticated;
drop policy if exists "members manage own goals" on public.member_goals;
create policy "members manage own goals" on public.member_goals for all to authenticated
  using (private.is_linked_member(organization_id,member_id))
  with check (private.is_linked_member(organization_id,member_id));
drop policy if exists "staff read member goals" on public.member_goals;
create policy "staff read member goals" on public.member_goals for select to authenticated
  using (private.has_org_role(organization_id,array['owner','manager','trainer','nutritionist']));

-- Gym announcements are authored by staff and read by linked gym members.
create table if not exists public.gym_announcements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid,
  title text not null check (length(trim(title)) between 2 and 120),
  body text not null check (length(trim(body)) between 2 and 4000),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (organization_id,branch_id) references public.branches(organization_id,id) on delete cascade,
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists gym_announcements_active_idx on public.gym_announcements(organization_id,starts_at desc);
alter table public.gym_announcements enable row level security;
grant select,insert,update,delete on public.gym_announcements to authenticated;
drop policy if exists "members read current gym announcements" on public.gym_announcements;
create policy "members read current gym announcements" on public.gym_announcements for select to authenticated
  using (starts_at <= now() and (ends_at is null or ends_at > now()) and private.is_linked_user_of_org(organization_id));
drop policy if exists "owners manage gym announcements" on public.gym_announcements;
create policy "owners manage gym announcements" on public.gym_announcements for all to authenticated
  using (private.has_org_role(organization_id,array['owner','manager']))
  with check (private.has_org_role(organization_id,array['owner','manager']));

create table if not exists public.member_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  member_id uuid not null,
  branch_id uuid,
  category text not null check (category in ('app','classes','facilities','staff','other')),
  rating integer not null check (rating between 1 and 5),
  message text not null check (length(trim(message)) between 2 and 2000),
  status text not null default 'new' check (status in ('new','reviewed','closed')),
  created_at timestamptz not null default now(),
  foreign key (organization_id,member_id) references public.members(organization_id,id) on delete cascade,
  foreign key (organization_id,branch_id) references public.branches(organization_id,id) on delete restrict
);
create index if not exists member_feedback_org_date_idx on public.member_feedback(organization_id,created_at desc);
alter table public.member_feedback enable row level security;
grant select,insert,update on public.member_feedback to authenticated;
create policy "members submit and read own feedback" on public.member_feedback for select to authenticated
  using (private.is_linked_member(organization_id,member_id));
create policy "members send feedback for themselves" on public.member_feedback for insert to authenticated
  with check (private.is_linked_member(organization_id,member_id));
create policy "owners manage feedback" on public.member_feedback for all to authenticated
  using (private.has_org_role(organization_id,array['owner','manager']))
  with check (private.has_org_role(organization_id,array['owner','manager']));

-- Assign each guest pass to the membership that grants it; keep the existing
-- organization daily safety limit as an additional cap.
create or replace function public.register_member_invitation(
  p_guest_name text,
  p_guest_email text default null,
  p_guest_phone text default null,
  p_visit_on date default current_date
)
returns table (id uuid, guest_name text, guest_email text, guest_phone text, visit_on date, status text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_member_id uuid; v_org_id uuid; v_branch_id uuid; v_membership_id uuid;
  v_limit integer; v_used integer; v_plan_limit integer;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if nullif(trim(p_guest_name),'') is null or (nullif(trim(p_guest_email),'') is null and nullif(trim(p_guest_phone),'') is null) then
    raise exception 'GUEST_DETAILS_REQUIRED' using errcode='22023';
  end if;
  if p_visit_on < current_date or p_visit_on > current_date + 30 then raise exception 'VISIT_DATE_OUT_OF_RANGE' using errcode='22023'; end if;
  select m.id,m.organization_id,m.home_branch_id into v_member_id,v_org_id,v_branch_id
    from public.members m join public.member_user_links l on l.member_id=m.id
    where l.user_id=(select auth.uid()) and l.revoked_at is null limit 1 for update of m;
  if v_member_id is null or v_branch_id is null then raise exception 'LINKED_MEMBER_REQUIRED' using errcode='42501'; end if;
  select ms.id,pl.guest_passes_per_period into v_membership_id,v_plan_limit
    from public.memberships ms join public.membership_plans pl on pl.id=ms.plan_id and pl.organization_id=ms.organization_id
    where ms.member_id=v_member_id and ms.status='active' and ms.starts_at <= p_visit_on::timestamptz
      and ms.ends_at >= p_visit_on::timestamptz order by ms.ends_at desc limit 1;
  if v_membership_id is null or coalesce(v_plan_limit,0)=0 then raise exception 'PLAN_DOES_NOT_ALLOW_GUESTS' using errcode='42501'; end if;
  select f.max_guest_invites_per_day into v_limit from public.member_app_features f
    where f.organization_id=v_org_id and f.allow_guest_invitations;
  if v_limit is null then raise exception 'GUEST_INVITATIONS_DISABLED' using errcode='42501'; end if;
  select count(*) into v_used from public.member_invitations i
    where i.member_id=v_member_id and i.visit_on=p_visit_on and i.status <> 'cancelled';
  if v_used >= v_limit then raise exception 'DAILY_GUEST_LIMIT_REACHED' using errcode='23514'; end if;
  select count(*) into v_used from public.member_invitations i
    where i.membership_id=v_membership_id and i.status <> 'cancelled';
  if v_used >= v_plan_limit then raise exception 'PLAN_GUEST_LIMIT_REACHED' using errcode='23514'; end if;
  return query insert into public.member_invitations(organization_id,branch_id,member_id,membership_id,guest_name,guest_email,guest_phone,visit_on)
    values(v_org_id,v_branch_id,v_member_id,v_membership_id,trim(p_guest_name),nullif(trim(p_guest_email),''),nullif(trim(p_guest_phone),''),p_visit_on)
    returning member_invitations.id,member_invitations.guest_name,member_invitations.guest_email,member_invitations.guest_phone,member_invitations.visit_on,member_invitations.status,member_invitations.created_at;
end;
$$;
revoke all on function public.register_member_invitation(text,text,text,date) from public,anon;
grant execute on function public.register_member_invitation(text,text,text,date) to authenticated;

-- The plan's total freeze allowance is enforced by the database, including
-- repeat freezes, so editing a client cannot bypass the gym's plan rules.
create or replace function public.freeze_my_membership(p_membership_id uuid, p_days integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_membership public.memberships%rowtype;
  v_allowance integer;
  v_used integer;
  v_freeze_until timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select * into v_membership from public.memberships where id=p_membership_id for update;
  if v_membership.id is null or not private.is_linked_member(v_membership.organization_id,v_membership.member_id) then raise exception 'MEMBERSHIP_NOT_FOUND' using errcode='42501'; end if;
  select freeze_days_per_period into v_allowance from public.membership_plans where id=v_membership.plan_id;
  if v_membership.status <> 'active' or v_membership.starts_at > now() or v_membership.ends_at <= now() or v_membership.freeze_until is not null then raise exception 'MEMBERSHIP_CANNOT_BE_FROZEN' using errcode='23514'; end if;
  if p_days not between 1 and 30 then raise exception 'FREEZE_DAYS_NOT_ALLOWED' using errcode='22023'; end if;
  select coalesce(sum((metadata->>'days')::integer),0) into v_used from public.membership_events where membership_id=p_membership_id and event_type='frozen';
  if p_days > greatest(v_allowance-v_used,0) then raise exception 'PLAN_FREEZE_LIMIT_REACHED' using errcode='23514'; end if;
  v_freeze_until := now()+make_interval(days=>p_days);
  update public.memberships set status='frozen',freeze_from=now(),freeze_until=v_freeze_until,ends_at=ends_at+make_interval(days=>p_days),updated_at=now() where id=p_membership_id;
  insert into public.membership_events(organization_id,membership_id,event_type,actor_user_id,reason,metadata)
    values(v_membership.organization_id,p_membership_id,'frozen',(select auth.uid()),'Member requested plan freeze',jsonb_build_object('days',p_days,'freeze_until',v_freeze_until));
  return p_membership_id;
end;
$$;
revoke all on function public.freeze_my_membership(uuid,integer) from public,anon;
grant execute on function public.freeze_my_membership(uuid,integer) to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='gym_announcements') then alter publication supabase_realtime add table public.gym_announcements; end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='membership_plans') then alter publication supabase_realtime add table public.membership_plans; end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='inbody_measurements') then alter publication supabase_realtime add table public.inbody_measurements; end if;
  end if;
end $$;
