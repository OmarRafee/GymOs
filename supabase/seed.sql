-- Synthetic demo gym, members, sessions, attendance and body-composition data.
-- These are sample records; no Auth accounts or passwords are created here.
insert into public.organizations(id,name,slug,timezone,currency)
values('10000000-0000-4000-8000-000000000001','GymOS Demo Fitness','gymos-pilot','Africa/Cairo','EGP')
on conflict (slug) do update set name=excluded.name,timezone=excluded.timezone,currency=excluded.currency;

insert into public.branches(id,organization_id,name,code,address,capacity)
values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Downtown Demo Gym','DOWNTOWN','Downtown Cairo',200)
on conflict (organization_id,code) do update set name=excluded.name,address=excluded.address,capacity=excluded.capacity;

insert into public.member_app_features(organization_id,allow_guest_invitations,max_guest_invites_per_day)
values('10000000-0000-4000-8000-000000000001',true,1)
on conflict (organization_id) do update set allow_guest_invitations=excluded.allow_guest_invitations,max_guest_invites_per_day=excluded.max_guest_invites_per_day,updated_at=now();

insert into public.membership_plans(id,organization_id,name,description,duration_days,price_minor,currency,guest_passes_per_period,freeze_days_per_period)
values
  ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Monthly Flex','Full gym access for 30 days.',30,120000,'EGP',1,3),
  ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Quarterly','90 days of gym access with a small bundle discount.',90,330000,'EGP',3,10),
  ('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Annual','365 days of gym access at the best monthly value.',365,1200000,'EGP',12,30)
on conflict (organization_id,name) do update set description=excluded.description,duration_days=excluded.duration_days,price_minor=excluded.price_minor,currency=excluded.currency,is_active=true,guest_passes_per_period=excluded.guest_passes_per_period,freeze_days_per_period=excluded.freeze_days_per_period;

insert into public.trainers(id,organization_id,branch_id,display_name,specialties,status)
values
  ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Mina Demo',array['Strength'],'active'),
  ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Nadia Demo',array['Yoga'],'active')
on conflict (id) do nothing;

insert into public.workout_exercises(id,organization_id,name,muscle_group,sort_order,is_active)
values
  ('e0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Bench Press','Chest',1,true),
  ('e0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Back Squat','Legs',2,true),
  ('e0000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Deadlift','Back & legs',3,true),
  ('e0000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','Lat Pulldown','Back',4,true),
  ('e0000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','Dumbbell Shoulder Press','Shoulders',5,true),
  ('e0000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','Leg Press','Legs',6,true),
  ('e0000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000001','Barbell Row','Back',7,true),
  ('e0000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000001','Cable Triceps Pushdown','Arms',8,true)
on conflict (organization_id,name) do update set muscle_group=excluded.muscle_group,sort_order=excluded.sort_order,is_active=true;

insert into public.members(id,organization_id,home_branch_id,member_number,first_name,last_name,email,status,joined_at)
values
  ('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','DEMO-0001','Demo','Member','demo.member@example.test','active',now()-interval '30 days'),
  ('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','DEMO-0002','Sample','Member','sample.member@example.test','active',now()-interval '75 days'),
  ('60000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','DEMO-0003','Trial','Member','trial.member@example.test','inactive',now()-interval '150 days')
on conflict (id) do nothing;

insert into public.member_invitations(id,organization_id,branch_id,member_id,guest_name,guest_email,visit_on,status)
values('f0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Alex Demo','alex.demo@example.test',current_date+1,'registered')
on conflict (id) do update set guest_name=excluded.guest_name,guest_email=excluded.guest_email,visit_on=excluded.visit_on,status=excluded.status;

insert into public.memberships(id,organization_id,member_id,plan_id,branch_id,starts_at,ends_at,status)
values
  ('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',now()-interval '3 days',now()+interval '27 days','active'),
  ('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001',now()-interval '60 days',now()+interval '30 days','active'),
  ('70000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',now()-interval '120 days',now()-interval '90 days','expired')
on conflict (id) do nothing;

update public.member_invitations set membership_id='70000000-0000-4000-8000-000000000001'
where id='f0000000-0000-4000-8000-000000000001';

insert into public.membership_events(id,organization_id,membership_id,event_type,occurred_at,reason)
values
  ('80000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','activated',now()-interval '3 days','Synthetic demo seed'),
  ('80000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','activated',now()-interval '60 days','Synthetic demo seed'),
  ('80000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000003','expired',now()-interval '90 days','Synthetic demo seed')
on conflict (id) do nothing;

-- Class types must exist before their session rows because classes reference them.
insert into public.class_types(id,organization_id,name,description,default_duration_minutes,color)
values
  ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Strength','Strength and conditioning.',50,'#b8df70'),
  ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Yoga','Mobility and recovery.',60,'#d8c9ef'),
  ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Cycling','Indoor cycling class.',45,'#f0b08e')
on conflict (organization_id,name) do update set description=excluded.description,default_duration_minutes=excluded.default_duration_minutes,color=excluded.color,is_active=true;

insert into public.classes(id,organization_id,branch_id,class_type_id,trainer_id,title,starts_at,ends_at,capacity,booking_opens_at,booking_closes_at)
values
  ('90000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','Strength & Conditioning',date_trunc('day',now())+interval '1 day 9 hours',date_trunc('day',now())+interval '1 day 9 hours 50 minutes',16,now(),date_trunc('day',now())+interval '1 day 8 hours'),
  ('90000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','Yoga Reset',date_trunc('day',now())+interval '1 day 11 hours',date_trunc('day',now())+interval '1 day 12 hours',14,now(),date_trunc('day',now())+interval '1 day 10 hours'),
  ('90000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001','Cycle & Sweat',date_trunc('day',now())+interval '2 days 18 hours',date_trunc('day',now())+interval '2 days 18 hours 45 minutes',18,now(),date_trunc('day',now())+interval '2 days 17 hours')
on conflict (id) do nothing;

insert into public.attendance_events(id,organization_id,branch_id,member_id,event_type,occurred_at,source,idempotency_key,metadata)
values
  ('a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','check_in',now()-interval '20 minutes','import','demo-seed:attendance:1','{"synthetic":true}'::jsonb),
  ('a0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','check_in',now()-interval '50 minutes','import','demo-seed:attendance:2','{"synthetic":true}'::jsonb),
  ('a0000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','check_in',now()-interval '2 days','import','demo-seed:attendance:3','{"synthetic":true}'::jsonb),
  ('a0000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','check_in',now()-interval '3 days','import','demo-seed:attendance:4','{"synthetic":true}'::jsonb),
  ('a0000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','check_in',now()-interval '4 days','import','demo-seed:attendance:5','{"synthetic":true}'::jsonb)
on conflict (id) do update set occurred_at=excluded.occurred_at,metadata=excluded.metadata;

insert into public.occupancy_snapshots(id,organization_id,branch_id,captured_at,inside_count,capacity)
values('b0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',now(),2,200)
on conflict (id) do update set captured_at=excluded.captured_at,inside_count=excluded.inside_count,capacity=excluded.capacity;

-- Synthetic, member-visible comparison results for the linked demo member.
insert into public.inbody_measurements(id,organization_id,member_id,measured_at,weight_kg,body_fat_percent,muscle_mass_kg,source,member_visible,height_cm,bmi,total_body_water_l,protein_kg,minerals_kg,body_fat_mass_kg,skeletal_muscle_mass_kg,waist_hip_ratio,visceral_fat_level,ecw_tbw_ratio,basal_metabolic_rate_kcal,inbody_score,target_weight_kg,weight_control_kg,fat_control_kg,muscle_control_kg,segmental_lean_mass,segmental_fat_mass)
values
  ('d0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001',now()-interval '35 days',82.4,25.2,33.1,'inbody_import',true,178,26.0,42.1,11.2,3.9,20.7,33.1,0.91,9,0.382,1715,74,75, -7.4,-5.8,-1.6,'{"right_arm":3.2,"left_arm":3.1,"trunk":25.4,"right_leg":9.0,"left_leg":8.9}'::jsonb,'{"right_arm":1.2,"left_arm":1.2,"trunk":10.8,"right_leg":3.2,"left_leg":3.1}'::jsonb),
  ('d0000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001',now()-interval '5 days',81.7,24.6,33.4,'inbody_import',true,178,25.8,42.5,11.3,3.9,20.1,33.4,0.90,8,0.381,1724,76,75,-6.7,-5.1,-1.6,'{"right_arm":3.3,"left_arm":3.2,"trunk":25.6,"right_leg":9.1,"left_leg":9.0}'::jsonb,'{"right_arm":1.2,"left_arm":1.2,"trunk":10.4,"right_leg":3.1,"left_leg":3.1}'::jsonb)
on conflict (id) do update set measured_at=excluded.measured_at,weight_kg=excluded.weight_kg,body_fat_percent=excluded.body_fat_percent,muscle_mass_kg=excluded.muscle_mass_kg,member_visible=true,height_cm=excluded.height_cm,bmi=excluded.bmi,total_body_water_l=excluded.total_body_water_l,protein_kg=excluded.protein_kg,minerals_kg=excluded.minerals_kg,body_fat_mass_kg=excluded.body_fat_mass_kg,skeletal_muscle_mass_kg=excluded.skeletal_muscle_mass_kg,waist_hip_ratio=excluded.waist_hip_ratio,visceral_fat_level=excluded.visceral_fat_level,ecw_tbw_ratio=excluded.ecw_tbw_ratio,basal_metabolic_rate_kcal=excluded.basal_metabolic_rate_kcal,inbody_score=excluded.inbody_score,target_weight_kg=excluded.target_weight_kg,weight_control_kg=excluded.weight_control_kg,fat_control_kg=excluded.fat_control_kg,muscle_control_kg=excluded.muscle_control_kg,segmental_lean_mass=excluded.segmental_lean_mass,segmental_fat_mass=excluded.segmental_fat_mass;

-- Sample workout history demonstrates saved load and rep progress.
insert into public.workout_logs(id,organization_id,member_id,exercise_id,performed_at,weight_kg,reps,sets)
values
  ('a1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000001',now()-interval '35 days',50,8,3),
  ('a1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000001',now()-interval '5 days',55,8,3),
  ('a1000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002',now()-interval '35 days',70,8,3),
  ('a1000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000002',now()-interval '5 days',75,8,3),
  ('a1000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000003',now()-interval '35 days',80,6,3),
  ('a1000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000003',now()-interval '5 days',85,6,3),
  ('a1000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000004',now()-interval '35 days',40,10,3),
  ('a1000000-0000-4000-8000-000000000008','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000004',now()-interval '5 days',45,10,3),
  ('a1000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000005',now()-interval '35 days',12,10,3),
  ('a1000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000005',now()-interval '5 days',14,10,3),
  ('a1000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000006',now()-interval '35 days',120,10,3),
  ('a1000000-0000-4000-8000-000000000012','10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000006',now()-interval '5 days',130,10,3)
on conflict (id) do update set performed_at=excluded.performed_at,weight_kg=excluded.weight_kg,reps=excluded.reps,sets=excluded.sets;

