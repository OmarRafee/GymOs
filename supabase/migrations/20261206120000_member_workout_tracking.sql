create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  muscle_group text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  member_id uuid not null,
  exercise_id uuid not null,
  performed_at timestamptz not null default now(),
  weight_kg numeric(7,2) not null check (weight_kg > 0),
  reps integer not null check (reps between 1 and 100),
  sets integer not null default 1 check (sets between 1 and 50),
  created_at timestamptz not null default now(),
  foreign key (organization_id, member_id) references public.members(organization_id, id) on delete cascade,
  foreign key (organization_id, exercise_id) references public.workout_exercises(organization_id, id) on delete restrict
);

create index workout_exercises_org_idx on public.workout_exercises(organization_id, sort_order, name) where is_active;
create index workout_logs_member_date_idx on public.workout_logs(member_id, performed_at desc);
create index workout_logs_exercise_date_idx on public.workout_logs(member_id, exercise_id, performed_at desc);

alter table public.workout_exercises enable row level security;
alter table public.workout_logs enable row level security;

grant select on public.workout_exercises, public.workout_logs to authenticated;
grant insert, update, delete on public.workout_exercises to authenticated;
grant insert on public.workout_logs to authenticated;

create policy "members read their gym exercise list" on public.workout_exercises
  for select to authenticated using (
    private.has_org_role(organization_id)
    or exists (
      select 1 from public.members m
      where m.organization_id = workout_exercises.organization_id
        and private.is_linked_member(m.organization_id, m.id)
    )
  );

create policy "staff manage gym exercise list" on public.workout_exercises
  for all to authenticated
  using (private.has_org_role(organization_id, array['owner','manager','trainer']))
  with check (private.has_org_role(organization_id, array['owner','manager','trainer']));

create policy "members read own workout logs" on public.workout_logs
  for select to authenticated using (private.is_linked_member(organization_id, member_id));

create policy "members log their own workouts" on public.workout_logs
  for insert to authenticated
  with check (private.is_linked_member(organization_id, member_id));

create table public.member_app_features (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  allow_guest_invitations boolean not null default false,
  max_guest_invites_per_day integer not null default 1 check (max_guest_invites_per_day between 1 and 20),
  updated_at timestamptz not null default now()
);

alter table public.member_app_features enable row level security;
grant select, insert, update on public.member_app_features to authenticated;
create policy "linked members and staff read app features" on public.member_app_features
  for select to authenticated using (
    private.has_org_role(organization_id)
    or exists (select 1 from public.members m where m.organization_id=member_app_features.organization_id and private.is_linked_member(m.organization_id,m.id))
  );
create policy "owners manage member app features" on public.member_app_features
  for all to authenticated using (private.has_org_role(organization_id,array['owner','manager']))
  with check (private.has_org_role(organization_id,array['owner','manager']));

create table public.member_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null,
  member_id uuid not null,
  guest_name text not null check (length(trim(guest_name)) between 2 and 100),
  guest_email text,
  guest_phone text,
  visit_on date not null default current_date,
  status text not null default 'registered' check (status in ('registered','checked_in','cancelled')),
  created_at timestamptz not null default now(),
  foreign key (organization_id,branch_id) references public.branches(organization_id,id) on delete cascade,
  foreign key (organization_id,member_id) references public.members(organization_id,id) on delete cascade,
  check (guest_email is not null or guest_phone is not null)
);
create index member_invitations_branch_date_idx on public.member_invitations(branch_id,visit_on,status);
create index member_invitations_member_date_idx on public.member_invitations(member_id,visit_on desc);
alter table public.member_invitations enable row level security;
grant select on public.member_invitations to authenticated;
create policy "members and staff read invitations" on public.member_invitations
  for select to authenticated using (
    private.is_linked_member(organization_id,member_id)
    or private.can_access_branch(organization_id,branch_id,array['owner','manager','branch_manager','receptionist'])
  );

create or replace function public.register_member_invitation(
  p_guest_name text,
  p_guest_email text default null,
  p_guest_phone text default null,
  p_visit_on date default current_date
)
returns table (id uuid, guest_name text, guest_email text, guest_phone text, visit_on date, status text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_member_id uuid;
  v_org_id uuid;
  v_branch_id uuid;
  v_limit integer;
  v_used integer;
begin
  if (select auth.uid()) is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if nullif(trim(p_guest_name),'') is null or (nullif(trim(p_guest_email),'') is null and nullif(trim(p_guest_phone),'') is null) then
    raise exception 'GUEST_DETAILS_REQUIRED' using errcode='22023';
  end if;
  if p_visit_on < current_date or p_visit_on > current_date + 30 then
    raise exception 'VISIT_DATE_OUT_OF_RANGE' using errcode='22023';
  end if;

  select m.id,m.organization_id,m.home_branch_id into v_member_id,v_org_id,v_branch_id
  from public.members m join public.member_user_links l on l.member_id=m.id
  where l.user_id=(select auth.uid()) and l.revoked_at is null
  limit 1 for update of m;
  if v_member_id is null or v_branch_id is null then raise exception 'LINKED_MEMBER_REQUIRED' using errcode='42501'; end if;

  select f.max_guest_invites_per_day into v_limit
  from public.member_app_features f where f.organization_id=v_org_id and f.allow_guest_invitations;
  if v_limit is null then raise exception 'GUEST_INVITATIONS_DISABLED' using errcode='42501'; end if;

  select count(*) into v_used from public.member_invitations i
  where i.member_id=v_member_id and i.visit_on=p_visit_on and i.status <> 'cancelled';
  if v_used >= v_limit then raise exception 'DAILY_GUEST_LIMIT_REACHED' using errcode='23514'; end if;

  return query insert into public.member_invitations(organization_id,branch_id,member_id,guest_name,guest_email,guest_phone,visit_on)
    values(v_org_id,v_branch_id,v_member_id,trim(p_guest_name),nullif(trim(p_guest_email),''),nullif(trim(p_guest_phone),''),p_visit_on)
    returning member_invitations.id,member_invitations.guest_name,member_invitations.guest_email,member_invitations.guest_phone,member_invitations.visit_on,member_invitations.status,member_invitations.created_at;
end;
$$;
revoke all on function public.register_member_invitation(text,text,text,date) from public,anon;
grant execute on function public.register_member_invitation(text,text,text,date) to authenticated;

create or replace function public.get_branch_occupancy(p_branch_id uuid)
returns table (inside_count integer, capacity integer, refreshed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_org_id uuid;
  v_capacity integer;
begin
  select b.organization_id,b.capacity into v_org_id,v_capacity from public.branches b
  where b.id=p_branch_id and b.is_active;
  if v_org_id is null then raise exception 'BRANCH_NOT_FOUND' using errcode='22023'; end if;
  if not (
    private.can_access_branch(v_org_id,p_branch_id,null)
    or exists (select 1 from public.members m where m.organization_id=v_org_id and m.home_branch_id=p_branch_id and private.is_linked_member(m.organization_id,m.id))
  ) then raise exception 'BRANCH_ACCESS_REQUIRED' using errcode='42501'; end if;

  return query select
    count(distinct a.member_id)::integer,
    v_capacity,
    now()
  from public.attendance_events a
  where a.branch_id=p_branch_id and a.event_type='check_in'
    and a.occurred_at >= now()-interval '90 minutes'
    and not exists (
      select 1 from public.attendance_events out_event
      where out_event.branch_id=a.branch_id and out_event.member_id=a.member_id
        and out_event.event_type='check_out' and out_event.occurred_at>a.occurred_at
    );
end;
$$;
revoke all on function public.get_branch_occupancy(uuid) from public,anon;
grant execute on function public.get_branch_occupancy(uuid) to authenticated;
