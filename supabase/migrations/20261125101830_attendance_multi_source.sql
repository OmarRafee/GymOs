-- Keep the attendance source constraint aligned with supported gym access systems.
alter table public.attendance_events
  drop constraint if exists attendance_events_source_check;

alter table public.attendance_events
  add constraint attendance_events_source_check
  check (source = any (array[
    'gymos_qr',
    'nfc',
    'barcode',
    'turnstile',
    'access_system',
    'staff_manual',
    'import'
  ]));
