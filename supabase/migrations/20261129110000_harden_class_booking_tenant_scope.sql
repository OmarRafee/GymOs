-- Prevent a linked member from booking a class belonging to another gym organization.
create or replace function public.book_class(p_class_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_class public.classes%rowtype;
  v_member_id uuid;
  v_member_org_id uuid;
  v_booking_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select m.id, m.organization_id
    into v_member_id, v_member_org_id
  from public.members m
  join public.member_user_links l
    on l.member_id = m.id
   and l.organization_id = m.organization_id
  where l.user_id = (select auth.uid())
    and l.revoked_at is null
    and m.status = 'active'
  limit 1;

  if v_member_id is null then
    raise exception 'MEMBER_ACCOUNT_NOT_LINKED' using errcode = '42501';
  end if;

  select *
    into v_class
  from public.classes
  where id = p_class_id
  for update;

  if not found
     or v_class.status <> 'scheduled'
     or v_class.organization_id <> v_member_org_id then
    raise exception 'CLASS_UNAVAILABLE' using errcode = '22023';
  end if;

  if now() < v_class.booking_opens_at or now() > v_class.booking_closes_at then
    raise exception 'BOOKING_WINDOW_CLOSED' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.memberships ms
    where ms.member_id = v_member_id
      and ms.organization_id = v_class.organization_id
      and ms.status = 'active'
      and ms.starts_at <= now()
      and ms.ends_at >= now()
  ) then
    raise exception 'ACTIVE_MEMBERSHIP_REQUIRED' using errcode = '42501';
  end if;

  if (
    select count(*)
    from public.class_bookings cb
    where cb.class_id = p_class_id
      and cb.status in ('booked', 'attended')
  ) >= v_class.capacity then
    raise exception 'CLASS_CAPACITY_REACHED' using errcode = '23514';
  end if;

  insert into public.class_bookings(organization_id, class_id, member_id)
  values (v_class.organization_id, p_class_id, v_member_id)
  on conflict (class_id, member_id)
  do update set status = 'booked', booked_at = now(), cancelled_at = null
  where public.class_bookings.status = 'cancelled'
  returning id into v_booking_id;

  if v_booking_id is null then
    raise exception 'ALREADY_BOOKED' using errcode = '23505';
  end if;

  return v_booking_id;
end;
$function$;

revoke all on function public.book_class(uuid) from public, anon;
grant execute on function public.book_class(uuid) to authenticated;
