# GymOS member account linking

GymOS no longer uses staff-generated membership linking codes.

## Member setup

1. In the admin website, create the member with at least one contact: email or phone.
2. Save phone numbers in international E.164 format, for example `+2010XXXXXXXX`.
3. The email and phone must belong to only one member record within that gym organization.

## Member sign-in

1. The member enters the same email or phone saved on their gym record in the mobile app.
2. Supabase sends an OTP to that contact.
3. The member enters the OTP in the app.
4. The app calls the `auto-link-member-account` Edge Function.
5. The function validates the Supabase JWT, requires a recent OTP or magic-link authentication method, matches the verified contact to exactly one active member, and links the account.

If a verified email and phone match different member records, linking is rejected until the gym corrects the contact details.

## Required Supabase Auth configuration

- **Email OTP:** In Authentication → Email Templates → Magic Link, use the OTP token variable `{{ .Token }}` in the email body. The app expects a numeric OTP, not a web confirmation link.
- **Phone OTP:** Enable the Phone provider in Authentication → Providers and configure a supported SMS provider with its credentials. Without an SMS provider, phone sign-in cannot send verification codes.
- Keep OTP expiry and rate limits enabled. Do not disable verification to make sign-in easier.

## Session and duplicate-account protection

- Supabase Auth enforces unique email addresses and phone numbers for Auth users.
- Database unique indexes enforce one email and one normalized E.164 phone per member organization.
- A member record can be linked to only one active Auth user.
- Only the latest verified member session can access member data. A new OTP sign-in replaces the previous active session for that member.
- The Edge Function requires a recent signed JWT authentication-method claim; a password-only session cannot claim a member record.

## Legacy code flow

- `create-member-link-code` now returns HTTP 410.
- Execute permission for `public.link_member_with_code(text)` has been revoked from authenticated users.
