alter table public.member_app_features
  add column if not exists member_pass_mode text not null default 'qr'
    check (member_pass_mode in ('qr','nfc','both'));

drop policy if exists "linked members read active membership plans" on public.membership_plans;
create policy "linked members read active membership plans"
  on public.membership_plans for select to authenticated
  using (is_active and private.is_linked_user_of_org(organization_id));

alter table public.workout_exercises
  add column if not exists owner_member_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'workout_exercises_owner_member_fk'
      and conrelid = 'public.workout_exercises'::regclass
  ) then
    alter table public.workout_exercises
      add constraint workout_exercises_owner_member_fk
      foreign key (organization_id, owner_member_id)
      references public.members(organization_id, id) on delete cascade;
  end if;
end;
$$;

drop policy if exists "members read their gym exercise list" on public.workout_exercises;
create policy "members read their gym exercise list"
  on public.workout_exercises for select to authenticated
  using (
    private.has_org_role(organization_id)
    or (owner_member_id is null and private.is_linked_user_of_org(organization_id))
    or (owner_member_id is not null and private.is_linked_member(organization_id, owner_member_id))
  );

drop policy if exists "members add their own exercises" on public.workout_exercises;
create policy "members add their own exercises"
  on public.workout_exercises for insert to authenticated
  with check (
    owner_member_id is not null
    and private.is_linked_member(organization_id, owner_member_id)
  );

create or replace function public.grant_gym_admin(p_organization_id uuid, p_email text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_org_role(p_organization_id, array['owner']) then
    raise exception 'OWNER_REQUIRED' using errcode = '42501';
  end if;
  select u.id into v_user_id from auth.users u
    where lower(u.email) = lower(trim(p_email)) limit 1;
  if v_user_id is null then raise exception 'ACCOUNT_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into public.organization_users as existing_admin(organization_id,user_id,role,status,invited_by,joined_at)
    values(p_organization_id,v_user_id,'owner','active',(select auth.uid()),now())
  on conflict(organization_id,user_id) do update
    set role='owner',status='active',invited_by=(select auth.uid()),joined_at=coalesce(existing_admin.joined_at,now());
  return v_user_id;
end;
$$;
revoke all on function public.grant_gym_admin(uuid,text) from public, anon;
grant execute on function public.grant_gym_admin(uuid,text) to authenticated;

-- Give the requested account owner access and its demo-member experience when it exists.
insert into public.organization_users(organization_id,user_id,role,status,joined_at)
select o.id,u.id,'owner','active',now()
from public.organizations o cross join auth.users u
where o.slug='gymos-pilot' and lower(u.email)='omarrafee@gmail.com'
on conflict(organization_id,user_id) do update set role='owner',status='active';

insert into public.member_user_links(organization_id,member_id,user_id,link_method)
select m.organization_id,m.id,u.id,'staff_verified'
from public.members m cross join auth.users u
where m.member_number='DEMO-0001' and lower(u.email)='omarrafee@gmail.com'
on conflict do nothing;
