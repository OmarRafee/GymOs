-- Allow a linked member to read only the public schedule metadata for their own gym.
create or replace function private.is_linked_user_of_org(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.member_user_links l
    where l.organization_id = p_org_id
      and l.user_id = (select auth.uid())
      and l.revoked_at is null
  );
$function$;

revoke all on function private.is_linked_user_of_org(uuid) from public, anon;
grant execute on function private.is_linked_user_of_org(uuid) to authenticated, service_role;

drop policy if exists "linked members read branches" on public.branches;
create policy "linked members read branches"
  on public.branches for select to authenticated
  using (private.is_linked_user_of_org(organization_id));

drop policy if exists "linked members read class types" on public.class_types;
create policy "linked members read class types"
  on public.class_types for select to authenticated
  using (private.is_linked_user_of_org(organization_id));

drop policy if exists "linked members read trainers" on public.trainers;
create policy "linked members read trainers"
  on public.trainers for select to authenticated
  using (private.is_linked_user_of_org(organization_id));

drop policy if exists "linked members read scheduled classes" on public.classes;
create policy "linked members read scheduled classes"
  on public.classes for select to authenticated
  using (
    status = 'scheduled'
    and private.is_linked_user_of_org(organization_id)
  );
