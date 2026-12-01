-- Grant the public website read access to announcements.
-- Existing RLS policy "Public reads active website announcements" restricts
-- anonymous requests to published, website-enabled records within visibility dates.
grant select on table public.church_announcements to anon;
