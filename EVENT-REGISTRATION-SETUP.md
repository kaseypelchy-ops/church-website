# Event Registration and Attendance Setup

1. In the church Supabase project, run `supabase/migrations/002_event_registrations.sql` using SQL Editor.
2. Wait for a successful production deployment, then sign in to `/admin/events`.
3. Edit a future event and enable on-site registration. Save as Published.
4. Visit the public event page and submit a test registration.
5. In administration choose **Registrations**, then mark the attendee as present.

## Privacy and operations
- Only authorized church administrators can read registration records and update attendance.
- Public registration is disabled by default; drafts and past events are not eligible.
- Duplicates are silently ignored by event/email to prevent email enumeration.
- Collect only adult attendee name and email until the church has approved consent and data-handling policies. Do not collect children's or sensitive details.
- The current code has honeypot protection, but no complete platform rate limiting, captcha, privacy notice, automatic confirmations, data export, or deletion request workflow. Configure abuse prevention, retention, and privacy policy before public promotion.
- Deleting an event cascades to registration records. No automatic cancellation emails are sent.
- Check-in and undo check-in are available in the admin dashboard. Registration capacity is not supported yet.
