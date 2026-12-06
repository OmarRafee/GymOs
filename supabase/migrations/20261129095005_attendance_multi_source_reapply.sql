-- Idempotent replay recorded by the Supabase migration API; keeps remote migration history reproducible.
alter table public.attendance_events drop constraint if exists attendance_events_source_check;
alter table public.attendance_events add constraint attendance_events_source_check check (source = any (array['gymos_qr','nfc','barcode','turnstile','access_system','staff_manual','import']));
