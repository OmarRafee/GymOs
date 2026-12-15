# GymOS database guide

This folder contains the Supabase database structure and trusted server functions. The database is the source of truth for the gym, member accounts, prices, class reservations, attendance, InBody scans and gym rules.

## How the data is organized

```mermaid
erDiagram
  organizations ||--o{ branches : has
  organizations ||--o{ members : has
  organizations ||--o{ membership_plans : offers
  members ||--o{ memberships : holds
  membership_plans ||--o{ memberships : prices
  members ||--o{ attendance_events : visits
  branches ||--o{ attendance_events : records
  members ||--o{ inbody_measurements : measures
  members ||--o{ workout_logs : tracks
  workout_exercises ||--o{ workout_logs : exercise
  branches ||--o{ classes : schedules
  classes ||--o{ class_bookings : reservations
  members ||--o{ class_bookings : books
  members ||--o{ member_invitations : invites
  memberships ||--o{ member_invitations : allows
  members ||--o{ member_goals : targets
  organizations ||--o{ gym_announcements : publishes
  members ||--o{ member_feedback : sends
```

| Table | What it stores |
|---|---|
| `organizations` | Gym company, currency, time zone and organization-wide settings. |
| `branches` | Gym locations and each location's capacity. |
| `members` | Member identity and home branch. |
| `organization_users` | Staff membership and roles, including the gym owner. |
| `member_user_links` | Secure link between a Supabase login and a gym member. |
| `membership_plans` | Current price, duration, guest passes, freeze allowance and class access. |
| `memberships` / `membership_events` | A member's subscriptions and their change history. |
| `attendance_events` / `occupancy_snapshots` | Check-ins, check-outs and historical capacity readings. Live occupancy uses the 90-minute check-in window. |
| `member_invitations` | Guest registrations, tied to the active subscription that grants the passes. |
| `classes` / `class_bookings` | Scheduled classes, capacity and each member's reservation state. |
| `inbody_measurements` | One scan per row. Model-dependent measurements are nullable; segmental data is stored as JSON. |
| `workout_exercises` / `workout_logs` | Gym exercise list, a member's private additions, and logged weight, reps and sets. |
| `member_goals` | Private member targets and completion state. |
| `gym_announcements` | Current gym or branch news displayed in the member app. |
| `member_feedback` | Member ratings and notes, visible to the member and authorized gym managers. |
| `audit_logs` | Administrative changes recorded for review. |

Every business table carries an `organization_id`; branches and member records are scoped to that gym. `organizations.settings` is the per-gym configuration document. The app currently reads `app_name`, `logo_url`, and `primary_color` from it. Owners can also select between gyms they own in the owner workspace. Keep new gym-specific options in this organization scope rather than global constants.

## Roles and privacy

- `owner` has organization-wide administration, including granting another owner.
- `manager` can maintain day-to-day organization data but cannot grant owner access.
- `branch_manager`, `receptionist`, `trainer`, `nutritionist` and `accountant` are limited to their assigned business tasks and branches by row-level security (RLS).
- Members can read their linked account information, published gym data, their own workouts and goals, and only InBody scans the gym has marked visible.
- RLS is enabled on exposed tables. Client apps use the public publishable key; the service-role key stays inside Supabase Edge Functions.

## Make a schema change

1. Add a new timestamped SQL file to `migrations/`; do not edit an already applied migration.
2. Add foreign keys and checks for valid data, indexes for common member/date lookups, and RLS policies for every new exposed table.
3. Run `npx supabase db push --remote` from the repository root after authenticating and linking the GymOS project.
4. Put synthetic sample rows in `seed.sql`. Seed data is for demos only and does not create real Auth users or passwords.

If the app reports a missing table or column, run [`verify_member_app_schema.sql`](./verify_member_app_schema.sql) in Supabase SQL Editor first. Apply pending migrations from this repository; do not create one-off production columns manually.

## Safe query examples

```sql
-- Current published plans and included visits
select name, price_minor, currency, duration_days, guest_passes_per_period
from public.membership_plans where is_active order by price_minor;

-- Scan history for one member (RLS still applies in the app)
select measured_at, weight_kg, body_fat_percent, skeletal_muscle_mass_kg, inbody_score
from public.inbody_measurements where member_id = '<member uuid>' order by measured_at desc;
```

Use Supabase SQL Editor for read-only inspection and migrations for repeatable changes. Never add real member data, credentials or service keys to `seed.sql` or Git.
