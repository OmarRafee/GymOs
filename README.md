# GymOS

GymOS is a pilot-first gym operations platform. This repository contains a locally run Next.js admin dashboard, an Expo member app, and the Supabase database/functions. No Vercel or third-party app hosting is used.

## Project structure

- `apps/admin` — local Next.js admin dashboard.
- `apps/mobile` — Expo + TypeScript app for iOS and Android; designed for Expo Go.
- `supabase/migrations` — versioned schema, indexes, constraints, RLS, Storage and Realtime setup.
- `supabase/README.md` — table map, relationship diagram, role rules and migration workflow.
- `supabase/functions` — trusted member-link and QR check-in functions.
- `supabase/seed.sql` — synthetic pilot organization, branch, plans, class types and demo records.
- `prototype` — the original browser-only concept, kept intact for reference. Its local sample data is not connected to Supabase.
- `BUSINESS_AND_LAUNCH.md` — pilot discovery and marketing notes.

## Requirements

- Node.js 22.13 or later (Expo SDK 58 requirement), npm, and Git.
- Expo Go installed on the iPhone.
- Access to the GymOS Supabase project.
- A physical device and computer on the same Wi-Fi for a direct Expo connection, or a working Expo tunnel.

## Configure local environment

The Supabase URL and publishable key are public client configuration. Service-role keys, database passwords, and other secrets must stay on the server and must never be added to either app's environment file.

Copy the examples:

```powershell
Copy-Item apps/admin/.env.example apps/admin/.env.local
Copy-Item apps/mobile/.env.example apps/mobile/.env
```

The project URL and publishable key are supplied in your local environment files. `.env*` files are ignored by Git. Keep the examples committed with placeholders only.

## Mobile sign-in

The mobile app uses email-only, passwordless sign-in. Enter an email address, receive a one-time code, and enter that code in the app. A new Auth account is created after its first code is verified. No name, password, or profile values are prefilled or sent during sign-in. Use the separate gym member-link code to connect an account to a member record.

For the hosted GymOS project, configure both **Magic Link** and **Confirm signup** email templates in Supabase Dashboard → Authentication → Email Templates to include `{{ .Token }}` and send the code instead of `{{ .ConfirmationURL }}`. Keep email confirmation enabled so new accounts must verify the emailed code. The app verifies codes with Supabase Auth `verifyOtp`.

## Install and run

From the repository root:

```powershell
npm install
npm run admin
```

The local admin dashboard opens at `http://localhost:3000`. It signs in with email and password, and reads/writes through Supabase RLS.

In another terminal:

```powershell
npm run mobile -- --lan
```

Expo prints a QR code. Open Expo Go on your iPhone, choose **Scan QR code**, and scan it while the phone and computer are on the same network. If LAN discovery is blocked, run `npm run mobile -- --tunnel` instead. The tunnel is provided by Expo for development; it is not app hosting.

## Supabase Cloud setup

The GymOS Cloud project is in region `eu-central-1`. Migrations and seed data are checked into this repo. The initial foundation migration and seed were applied previously. New demo prices, sessions, occupancy, and InBody sample records in `supabase/seed.sql` are not automatically applied to an existing cloud project. Run that SQL from the Supabase SQL Editor after checking the project and reviewing the synthetic rows. After schema changes, authenticate the Supabase CLI and link the project:

```powershell
# Install the official CLI on Windows with Scoop (once):
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase

supabase login
supabase link --project-ref igzrdlxxwcrpsvphqyiw
supabase db push --remote
```

Deploy Edge Functions after linking:

```powershell
supabase functions deploy create-member-link-code --project-ref igzrdlxxwcrpsvphqyiw
supabase functions deploy member-qr --project-ref igzrdlxxwcrpsvphqyiw
supabase functions deploy check-in --project-ref igzrdlxxwcrpsvphqyiw
```

The functions use Supabase-managed `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` inside the Edge runtime. No service-role key belongs in a client or GitHub.

## Owner and member account

The owner migration grants `omarrafee@gmail.com` owner access if that account already exists in GymOS Auth, and links it to the seeded demo member so it can use member screens too. Create or sign in to the account before applying the migration. Only an owner can promote another existing GymOS account to owner from the Admin tab or local admin dashboard; the invited person must sign up first.

Use the admin dashboard to add members and issue a 15-minute one-time linking code when connecting a different member account.

The member linking screen is `gymos://link-member` in an installed GymOS app. In Expo Go, open **Home → Link membership** (or **Profile → Link membership**) and enter the 15-minute code from **Admin → Members → Generate code**. The dashboard also displays a `gymos://link-member?code=...` deep link for installed builds.

## What's implemented

- Email/password authentication for the local admin dashboard; mobile sign-in and account creation use email OTP only.
- Organization/branch-aware schema, memberships, linked member accounts, attendance, occupancy, classes, class bookings, InBody measurement metadata, private report storage, and audit records.
- RLS policies for staff roles and linked members.
- Mobile attendance calendar with visit streak and last-30-day comparisons, plus a personal exercise log for sets, reps, and weight.
- Time-window gym occupancy: each unique member check-in counts for 90 minutes, then drops from the live percentage without requiring a checkout.
- Gym-controlled guest invitations, per-member daily limits, and a staff view of registered guests.
- Admin member creation with a membership in one database transaction.
- One-time member linking codes, expiring member QR credentials, and idempotent check-in through Edge Functions.
- Mobile home with percentage occupancy, plan history and freeze/resume controls, published plan options, class booking and cancellation, digital membership card with rotating one-time QR, account linking, InBody results shared by staff, and a polished profile.
- Gym-selected QR/NFC/both pass mode. QR is usable in Expo Go; an NFC-only gym requires compatible NFC hardware and a native iOS development build.
- Home screen guest registration, subject to the gym invitation policy and per-day limit.
- Personal exercise creation and saved weight/reps/sets history, plus attendance calendar and trends.
- A single exercise dropdown with a reusable workout form and recent-session comparison.
- Expanded InBody scan details for body composition, ratios, visceral fat, metabolic rate, score, control targets and segmental mass when available.
- Per-plan guest-pass and freeze-day limits enforced by Supabase, with guest visits linked to the granting membership.
- Personal goals, gym announcements, and owner tools in the member app to edit plan prices and allowances, branch capacity, guest rules, pass mode, announcements and owner grants.
- Admin dashboard restricted to active owners, with member creation/link codes, manual attendance, live metrics, class scheduling, live plan-price editing, guest settings, pass mode, InBody entry, and owner promotion for existing accounts.
- Seeded synthetic organization, Downtown Club branch, plans, class types, members, and attendance data.

## Not in the pilot yet

Payment gateway, real gym vendor integrations, NFC hardware, push notifications, waitlist promotion, personal training packages/credits, nutrition plans, automatic InBody device import, private report-file preview/download, and production deployment. Manual InBody values can be entered by authorized staff; member-visible results appear in the mobile app. QR check-in works through the camera scanner. NFC is not enabled in Expo Go; NFC requires a compatible native module and usually a custom development build, so QR remains the usable Expo Go option until the gym identifies compatible hardware.

The `prototype` folder is an offline concept only; do not use its numbers for business decisions.
