# Volunteer Interest Intake
- Public form: `/get-involved`
- Private admin queue: `/admin/volunteers`
- Run migration `supabase/migrations/005_volunteer_interests.sql` (after 001). Migration enables RLS and column-limited anonymous inserts. Existing approved event administrators may view/update.
- Follow-up states: New → Contacted → Connected or Closed. States only track conversations, not volunteer clearance.
- No automatic emails, assignments, background-check processing, or messaging. Do not use this as approval for service in child-facing roles.
- Form uses validation and a honeypot. Add IP rate limiting/CAPTCHA before high-volume traffic. Queue fetch initially supports 1,000 recent submissions. Don't treat a full 1,000-row result as complete historical reporting.
