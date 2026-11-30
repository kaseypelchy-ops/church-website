# Church Contact & Inquiry Inbox
The public Contact page saves inquiries to Supabase. No email provider is needed.
## Production setup
1. Run `supabase/migrations/004_church_inquiries.sql` in the church Supabase project's SQL editor after migration 001.
2. The migration creates `church_inquiries`, enables RLS, allows anonymous inserts of only name/email/subject/message, and restricts reading/updating to approved users in `event_admins`.
3. Deploy the matching GitHub revision in Vercel.
4. Use `/contact` to submit a message, and `/admin/inquiries` to review it with the same admin account used for events.
5. Change status from New to In progress to Resolved; add private staff notes and save.
There are no notification emails, CAPTCHA, attachments, assignment workflows, or public replies. Staff must check the private inbox. Public form includes a honeypot, validation, and no returned inquiry record; deploy additional abuse protection before high traffic. The first release lists up to 1,000 recent inquiries; pagination is a future enhancement.
