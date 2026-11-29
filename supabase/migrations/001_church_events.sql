-- Apply once in the Supabase SQL Editor. Do not expose service-role keys in the website.
create extension if not exists pgcrypto;

create table if not exists public.event_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.event_admins enable row level security;
revoke all on public.event_admins from anon;
grant select on public.event_admins to authenticated;
create policy "Admins view their own authorization" on public.event_admins
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.is_event_admin(target_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.event_admins where user_id = target_id); $$;
revoke all on function public.is_event_admin(uuid) from public;
grant execute on function public.is_event_admin(uuid) to authenticated;

create table if not exists public.church_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 150),
  description text not null default '' check (length(description) <= 5000),
  category text not null default '' check (length(category) <= 80),
  location text not null default '' check (length(location) <= 200),
  starts_at timestamptz not null,
  ends_at timestamptz check (ends_at is null or ends_at > starts_at),
  registration_url text check (registration_url is null or length(registration_url) <= 500),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists church_events_public_dates on public.church_events(status, starts_at);
alter table public.church_events enable row level security;
grant select on public.church_events to anon, authenticated;
grant insert, update, delete on public.church_events to authenticated;
create policy "Public reads published events" on public.church_events
  for select to anon, authenticated using (status = 'published');
create policy "Admins read all events" on public.church_events
  for select to authenticated using ((select public.is_event_admin(auth.uid())));
create policy "Admins insert events" on public.church_events
  for insert to authenticated with check ((select public.is_event_admin(auth.uid())));
create policy "Admins update events" on public.church_events
  for update to authenticated
  using ((select public.is_event_admin(auth.uid())))
  with check ((select public.is_event_admin(auth.uid())));
create policy "Admins delete events" on public.church_events
  for delete to authenticated using ((select public.is_event_admin(auth.uid())));

create or replace function public.set_event_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
create trigger set_church_event_updated_at before update on public.church_events
for each row execute function public.set_event_updated_at();

-- After creating a church admin via Authentication > Users, allowlist the UUID:
-- insert into public.event_admins (user_id) values ('REPLACE_WITH_AUTH_USER_UUID');
