-- Run in Supabase SQL Editor after 001_church_events.sql.
-- Repeatable migration. Never store service-role credentials in the website.

alter table public.church_events
  add column if not exists registration_enabled boolean not null default false;

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.church_events(id) on delete cascade,
  attendee_name text not null check (length(trim(attendee_name)) between 2 and 120),
  attendee_email text not null check (length(attendee_email) <= 254),
  checked_in_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists event_registration_unique_email
  on public.event_registrations (event_id, lower(attendee_email));
create index if not exists event_registration_event_created
  on public.event_registrations (event_id, created_at);

alter table public.event_registrations enable row level security;
revoke all on public.event_registrations from anon, authenticated;
grant select, update on public.event_registrations to authenticated;
-- No direct read or write permissions for the public, even for their own registration.
do $migration$
begin
  if not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'event_registrations'
      and policyname = 'Event admins read registrations') then
    create policy "Event admins read registrations"
      on public.event_registrations for select to authenticated
      using ((select public.is_event_admin(auth.uid())));
  end if;
  if not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'event_registrations'
      and policyname = 'Event admins check in attendees') then
    create policy "Event admins check in attendees"
      on public.event_registrations for update to authenticated
      using ((select public.is_event_admin(auth.uid())))
      with check ((select public.is_event_admin(auth.uid())));
  end if;
end
$migration$;

-- RPC is the ONLY anonymous insertion path. It returns no attendee data.
-- Unique index prevents the same email registering twice for one event.
create or replace function public.register_for_church_event(
  p_event_id uuid,
  p_name text,
  p_email text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned_name text := trim(coalesce(p_name, ''));
  cleaned_email text := lower(trim(coalesce(p_email, '')));
begin
  if length(cleaned_name) not between 2 and 120
     or length(cleaned_email) not between 5 and 254
     or cleaned_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
    raise exception 'Invalid registration details' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.church_events e
    where e.id = p_event_id
      and e.status = 'published'
      and e.registration_enabled = true
      and e.registration_url is null
      and e.starts_at > now()
  ) then
    raise exception 'Event registration is closed' using errcode = '22023';
  end if;

  insert into public.event_registrations (event_id, attendee_name, attendee_email)
    values (p_event_id, cleaned_name, cleaned_email)
    on conflict do nothing;
end
$$;
revoke all on function public.register_for_church_event(uuid,text,text) from public;
grant execute on function public.register_for_church_event(uuid,text,text) to anon, authenticated;
