# Pastoral Care — first release
Development only. Do not use real pastoral information until the church has approved the access model and the migration has been tested in an isolated staging database.

## How it works
- Church Office → People → Pastoral Care.
- A pastor can create a care record linked to an existing person and/or household, manage status and assignment, and add confidential notes.
- A caregiver can see only cases explicitly marked "Pastor and assigned caregiver" and assigned to their account. They can create follow-ups and visits and update their status. Case metadata and linked names are visible to them; confidential notes and prayer requests are not.
- Public Contact → Prayer accepts optional name/email, request and sharing preference. Get Involved links directly to this form. Requests are inserted into a separate pastoral table and never the general Messages inbox. Pastors review and close requests manually.
- Sharing preference records the requester's intent only; this release does not publish or send prayer requests to anyone.
- Follow-ups and visits are deliberately isolated from the general staff Task Center and public calendar.
- No notifications, AI processing, bulk exports, public prayer list, or note editing/deletion in v1. Notes are append-only for application users; add a correction as a new note.
- No existing contact submissions are automatically migrated or reclassified. Older prayers submitted as general contact messages remain governed by existing inbox permissions.

## Authorization and rollout
The existing application uses Supabase Auth and the `event_admins` allowlist. Office workspaces are navigation preferences, not security roles. The new `pastoral_care_users` roster is separate and has no automatic role grants. The API verifies the current session and roster. Supabase RLS additionally checks that the account remains in both allowlists. A pastor can view all care records, notes and prayer requests. Normal Church Office admins, unauthenticated users and unassigned caregivers cannot read them. No service key is used by the feature. Database owners and privileged service credentials retain their inherent database access.

Before enabling:
1. Review approved pastoral users, consent policy, retention and correction procedures, and safeguarding practices with church leadership. Decide who may act as pastor or caregiver.
2. Apply only the included migration to an isolated staging database with the existing schema. Run the tests and check Supabase security advisors.
3. Add explicitly authorized existing office users via a privileged SQL administrator in staging. Example (replace UUID and name with the approved account; **do not run until authorized**):
   ```sql
   insert into public.pastoral_care_users (user_id, display_name, role)
   values ('<approved-auth-user-uuid>', '<approved-display-name>', 'pastor');
   ```
   For assigned care team members use role `caregiver`. Remove roster access to revoke pastoral access; removal may be blocked if recorded assignments/foreign keys require retention decisions.
4. Test with synthetic data as a pastor, two different caregivers, ordinary admin, non-office user and anonymous visitor. Confirm private records, notes and prayer requests never appear in general search, inbox, staff task center or public website.
5. Only after approval, back up and migrate production, provision approved accounts, deploy the code and repeat a minimal synthetic smoke test. No production changes were applied during development.

## Local testing
`npm test` runs the actual migration in an isolated PGlite PostgreSQL instance with synthetic identities and records. `npx tsc --noEmit` and ESLint validate the code. This is not a live authenticated staging/browser acceptance test. Production Supabase and Vercel remain unchanged.

## Follow-on work
- Dedicated access/mutation audit trail, documented retention and secure deletion policy.
- Prayer-team consent review and sanitized sharing workflow; never publish the original request automatically.
- Case-level assignment history and individual task assignments, reminders and calendar integration designed to avoid leaking sensitive metadata.
- Pagination for larger care histories; verify API row limits before relying on dashboard totals.
- Public intake abuse protection stronger than the existing honeypot and size checks.
