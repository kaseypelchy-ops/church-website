# Salt & Light — Event Management Setup

## Current state
Event manager, database migration, protected administrative endpoints, public event directory, and detail pages are implemented in code. **They will not operate until Supabase is configured.** Existing public pages keep working and show a friendly empty-events message until then.

## 1. Provision Supabase
1. Create a Supabase project for the church (church-owned account recommended).
2. Open SQL Editor and execute `supabase/migrations/001_church_events.sql` **one time**.
3. In Project Settings > API, copy project URL and **anon/publishable** key. Never put the service-role/secret key in frontend environment variables.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel project settings for production and preview, then redeploy.

## 2. Approve an administrator
1. Create an actual church admin account in Supabase Authentication > Users (or invite and confirm the user).
2. Copy the authenticated user's UUID.
3. Run `insert into public.event_admins (user_id) values ('<user-uuid>');` in the SQL Editor. This is the explicit access allowlist.
4. Sign into `/admin/events`. Do not enable public signups for event administrators.

## 3. Operational workflow
- Draft events are only visible to approved administrators.
- Published events appear on the public `/events` page and home page **when their start date is in the future**.
- Staff can edit, delete, publish, unpublish, and link to external registration pages.
- Event details are at `/events/<uuid>`.
- Dates are shown in `America/New_York` for the public. Admin date entry currently uses the browser's timezone; church staff should use a device configured for Eastern Time.
- Admin sessions expire after approximately one hour. Sign in again when needed.

## 4. Smoke tests
- Without credentials: public pages load, admin cannot log in.
- With admin account: create draft -> draft absent publicly; publish -> visible publicly.
- Edit location and date -> public pages update.
- Remove event -> disappears from public directory.
- Non-admin Supabase user: access denied, including direct API requests.
- Verify mobile rendering, accessibility, Eastern Daylight/Saving timezone boundaries, and registration URL.
- Do not use real registrations or sensitive church information until the church approves policies and operational controls.

## Production follow-up
Add rate limiting / WAF protection to login, notification workflows, calendar views, recurring event rules, images, and registration management as separate tasks. Supabase row-level security is the core authorization layer here, but it does not replace operational monitoring.
