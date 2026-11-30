# Event registration, attendance, and confirmations

The site supports visitor signup, a private attendee list with search and CSV export, check-in, attendee corrections, reversible cancellation, and optional confirmation email. Registration and attendance work without an email provider.

## Enable registration management

1. In the church's Supabase project, open **SQL Editor → New query**.
2. Copy and run [`supabase/migrations/003_registration_management_and_email.sql`](supabase/migrations/003_registration_management_and_email.sql). Migrations 001 and 002 must already be applied. The script runs in a transaction, can be rerun, and preserves existing attendees. It sends no emails.
3. Deploy the latest `main` commit in Vercel, or wait for the GitHub deployment.
4. Open `/admin/events`, sign in, and select **Registrations** for the event. Refresh if the setup notice is still showing.

Deploying the code before migration 003 is supported: the existing attendee list and attendance controls remain available; editing, cancellation, and confirmations wait for setup.

For a fresh database, apply migrations 001, 002, then 003 in order. Follow [EVENT-MANAGEMENT-SETUP.md](EVENT-MANAGEMENT-SETUP.md) to create an approved admin. Enable **on-site event registration** on a published, future event to show the signup form on its event details page.

## Organizer workflow

- **Search attendees** finds a name or email within the selected **Active**, **Cancelled**, or **All** view. Search ignores capitalization and surrounding spaces. The filter counts always describe the whole event; the result count shows how many registrations match the current search.
- **Export CSV** downloads exactly the registrations shown by the current status filter and search, using the most recently loaded attendee data. Choose **All** and clear the search for the complete event roster, or choose **Active** for the current guest list. Use **Refresh** first to pick up signups and changes from other admins. Export is unavailable when there are no matching registrations or while data is loading or being saved.
- **Edit attendee** corrects the name or email. Saving does not send a message. If the email changes, the corrected address can receive a new confirmation through **Send confirmation**.
- **Cancel registration** retains the record, clears attendance, and moves it to **Cancelled**. Active and attended counts exclude cancelled registrations.
- **Restore registration** returns the attendee to Active without marking attendance. It does not send another message automatically.
- **Mark attended / Undo check-in** works for active registrations.
- **Registrations** remains available when you disable new signups for an event.
- **Refresh** reloads saved status. Closing the panel, switching events, or signing out discards the attendee data from that panel.

CSV files include the event title and date, attendee name and email, registration status, attendance status, and registration/check-in/cancellation dates. Dates use Eastern Time and include EST or EDT. Files open in spreadsheet applications with Unicode names preserved; text that could be interpreted as a spreadsheet formula is exported as text. Downloads are created in the administrator's browser from the private attendee list. They do not send email or create a public attendee link.

An email can register only once per event, including cancelled records. Repeating a public signup leaves the original record unchanged; it never corrects details or restores a cancellation. Staff should edit or restore the existing registration. The public response intentionally does not disclose whether that email was already registered.

Cancellation retains the attendee's information. Deleting the whole event still permanently removes its registrations and confirmation records. There is no visitor self-service edit/cancellation link in this version.

## Enable confirmation emails with Resend

This is a separate setup step. No email provider is required to use registration management.

### 1. Prepare the sender

In [Resend](https://resend.com), add and verify a domain the church owns. Use its supplied DNS records and wait until the domain is verified. Choose an address on that domain for sending, such as `events@YOUR_CHURCH_DOMAIN`, and create a sending API key.

A Gmail address and the `vercel.app` website address are not church-owned sending domains. Resend's default `resend.dev` domain is only for test messages to the Resend account owner's address. See [verified domains](https://resend.com/docs/dashboard/domains/introduction) and [test-domain restrictions](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).

### 2. Add server environment variables in Vercel

Open the existing church website project, then **Settings → Environment Variables**. Add these for **Production**. Enter secrets directly in Vercel; do not put them in GitHub, browser code, screenshots, or chat.

| Variable | Value |
| --- | --- |
| `REGISTRATION_EMAIL_ENABLED` | `true` when the rest of setup is complete; `false` disables sending |
| `RESEND_API_KEY` | Sending API key from Resend |
| `REGISTRATION_EMAIL_FROM` | `Salt & Light Church <events@YOUR_VERIFIED_DOMAIN>` |
| `REGISTRATION_EMAIL_REPLY_TO` | Optional monitored church email address; replies go here |
| `SITE_URL` | `https://saltlightchurch.vercel.app` (replace if the production domain changes) |
| `SUPABASE_SECRET_KEY` | A server secret key from the same Supabase project, beginning `sb_secret_` |

Keep the existing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` values. A legacy Supabase service-role JWT may be supplied as `SUPABASE_SERVICE_ROLE_KEY` instead of `SUPABASE_SECRET_KEY`. Never use a privileged key in either `NEXT_PUBLIC` field. The code sends new Supabase secret keys in `apikey` and legacy JWTs in `apikey` plus Bearer authorization. See [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).

Redeploy after changing environment variables. Vercel preview deployments intentionally do not send confirmation emails. The admin panel reports whether the application has the required configuration; that indicator does not verify the provider key or domain.

### 3. Test from production

1. Use a future, published event and an email address you control that has not already registered for it.
2. Submit the public registration. The saved registration should appear in the admin list immediately.
3. The new confirmation is processed after the signup response. Wait briefly, then select **Refresh** in Registrations.
4. Confirm **Confirmation sent** appears and check the inbox and spam folder. The email includes the event name, date/time in Eastern Time, location when provided, and a link to the event page.
5. Submit the same email again. There should be one registration and no second confirmation.
6. For an existing test attendee, **Send confirmation** sends its first message explicitly. Enabling email does not send to the historical list automatically.

No actual emails are sent by the automated tests. An email accepted by Resend is marked sent; this is not a guarantee of inbox delivery. Inspect Resend's delivery events for bounces or recipient-server rejection.

## Failure and retry behavior

The registration is the source of truth. A provider error or timeout does not roll back a saved signup. Admins can see pending, sending, sent, failed, cancelled, and review statuses.

Each confirmation has a private database job. Claiming a job is atomic, sending has a two-minute lease, and the exact request payload is saved before calling Resend. A failed attempt can be retried with **Retry confirmation**. Sent confirmations do not have a resend button. An email correction creates a job for the new address; a name-only correction does not resend an already accepted message.

Retries use the same job ID and saved payload. Resend's idempotency window is 24 hours; the application stops uncertain replays after 23 hours and shows **Confirmation status needs review**. Check that job in the Resend dashboard before further action. A site maintainer can reconcile its stored status with the provider result; there is no automatic resend after this boundary. Do not reset a job ID merely to bypass that check. See [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys).

There is no scheduled background sender or bulk-send button in this version. A new website signup starts its own confirmation; an authorized admin can send or retry individually. Signups made while email is disabled remain saved and can be sent individually later. Direct anonymous database RPC submissions do not trigger an external email send.

If an edit or cancellation reports a confirmation in progress, refresh and retry after the send finishes. Cancelling cannot recall an email already accepted by the provider. Event details in an attempted confirmation stay frozen for safe retry; updating an event does not send a new notice.

## Quick verification after migration

Use one test registration:

1. Correct its name, save, refresh the page, and confirm the correction persists.
2. Mark attended, cancel, then view **Cancelled**. Confirm it no longer contributes to active/attended totals.
3. Restore, refresh, and confirm it is active with no attendance mark.
4. Try changing its email to an address already registered for the same event. Expect a clear conflict and unchanged saved data.
5. Turn off new on-site registration for that event. Confirm its existing attendee list remains accessible.

## Privacy and maintenance

Only approved event admins can read attendee and confirmation records. The public RPC returns no attendee data. The private signup/result and email-worker functions are executable only by the Supabase service role; all admin HTTP mutations also require an approved session and matching request origin. The database enforces cancellation and identity rules even for direct authenticated updates.

Confirmation messages share the recipient's name, email, and relevant event details with Resend. The public form discloses the email-service use when configured. Names and event text are escaped before insertion into HTML messages. No credentials or attendee data are written to application error logs.

The signup form has a honeypot and per-event email uniqueness. It does not include CAPTCHA, a comprehensive rate limiter, capacity limits, or a waitlist. Configure hosting abuse controls if traffic requires them.

## Development checks

Run `npm ci`, `npm run lint`, `npm test`, and `npm run build`.

Database tests use in-memory PostgreSQL through PGlite to execute the migrations, permissions, RLS policies, and functions. Only the unavailable PGlite `pgcrypto` extension declaration is skipped; built-in `gen_random_uuid` remains available. Tests cover successive competing claims, not independent concurrent database sessions. Mail and route tests mock external requests. These tests never connect to the production database or send messages.
