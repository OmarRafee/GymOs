-- Run this in Supabase SQL Editor to see whether the mobile-app migrations exist.
-- Missing rows mean the migration that creates the object has not been applied.
with expected(object_name, object_kind) as (
  values
    ('public.member_goals','table'),
    ('public.gym_announcements','table'),
    ('public.member_feedback','table'),
    ('public.membership_plans.guest_passes_per_period','column'),
    ('public.membership_plans.freeze_days_per_period','column'),
    ('public.member_invitations.membership_id','column'),
    ('public.inbody_measurements.segmental_lean_mass','column'),
    ('public.inbody_measurements.segmental_fat_mass','column'),
    ('public.workout_logs.delete_policy','policy'),
    ('public.organizations.owner_update_policy','policy')
)
select e.object_name,
  case e.object_kind
    when 'table' then exists(select 1 from information_schema.tables t where t.table_schema='public' and t.table_name=split_part(e.object_name,'.',2))
    when 'column' then exists(select 1 from information_schema.columns c where c.table_schema='public' and c.table_name=split_part(e.object_name,'.',2) and c.column_name=split_part(e.object_name,'.',3))
    when 'policy' then exists(select 1 from pg_policies p where p.schemaname='public' and p.tablename=split_part(e.object_name,'.',2) and p.policyname=case e.object_name when 'public.workout_logs.delete_policy' then 'members delete own workout logs' else 'owners update organization settings' end)
  end as exists_in_database
from expected e order by e.object_name;
