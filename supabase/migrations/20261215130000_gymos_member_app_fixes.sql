-- Repair app features referenced by the member app and enable owner-managed branding.
-- Safe to re-run. Keep this additive so tenant data remains untouched.

alter table public.membership_plans
  add column if not exists guest_passes_per_period integer not null default 0
    check (guest_passes_per_period between 0 and 100),
  add column if not exists freeze_days_per_period integer not null default 0
    check (freeze_days_per_period between 0 and 365);

alter table public.member_invitations add column if not exists membership_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='member_invitations_membership_fk') then
    alter table public.member_invitations add constraint member_invitations_membership_fk
      foreign key (organization_id,membership_id)
      references public.memberships(organization_id,id) on delete restrict;
  end if;
end $$;
update public.member_invitations i set membership_id=(
  select ms.id from public.memberships ms
  where ms.organization_id=i.organization_id and ms.member_id=i.member_id
    and ms.starts_at::date <= i.visit_on and ms.ends_at::date >= i.visit_on
  order by ms.ends_at desc limit 1
) where i.membership_id is null;
create index if not exists member_invitations_membership_idx on public.member_invitations(membership_id,status);

grant delete on public.workout_logs to authenticated;
drop policy if exists "members delete own workout logs" on public.workout_logs;
create policy "members delete own workout logs" on public.workout_logs
  for delete to authenticated using (private.is_linked_member(organization_id,member_id));

-- Members connected with a one-time link can read their organization branding.
drop policy if exists "linked members read their organization" on public.organizations;
create policy "linked members read their organization" on public.organizations for select to authenticated
  using (exists (
    select 1 from public.member_user_links l
    where l.organization_id=organizations.id and l.user_id=(select auth.uid()) and l.revoked_at is null
  ));

grant update on public.organizations to authenticated;
drop policy if exists "owners update organization settings" on public.organizations;
create policy "owners update organization settings" on public.organizations for update to authenticated
  using (private.has_org_role(id,array['owner']))
  with check (private.has_org_role(id,array['owner']));

-- Announcements with an explicit end time automatically stop appearing in the member app.
create index if not exists gym_announcements_home_idx
  on public.gym_announcements(organization_id,starts_at desc,ends_at);
