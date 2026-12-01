-- Church Office ministry coordination v1. No automatic identity merges or child-serving clearances.
begin;
create table public.ministry_teams(
 id uuid primary key default gen_random_uuid(),
 name text not null unique check(length(trim(name)) between 2 and 100),
 category text not null check(category in ('hospitality','worship','events','missions','general')),
 description text not null default '' check(length(description)<=1200),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.ministry_participation(
 id uuid primary key default gen_random_uuid(),
 team_id uuid not null references public.ministry_teams(id) on delete restrict,
 person_id uuid not null references public.church_people(id) on delete restrict,
 team_role text not null default 'volunteer' check(length(trim(team_role)) between 2 and 60),
 status text not null default 'interested' check(status in ('interested','active','inactive')),
 created_at timestamptz not null default now(),
 unique(team_id,person_id)
);
create table public.ministry_shifts(
 id uuid primary key default gen_random_uuid(),
 participation_id uuid not null references public.ministry_participation(id) on delete restrict,
 starts_at timestamptz not null,
 ends_at timestamptz not null check(ends_at>starts_at),
 location text not null default '' check(length(location)<=120),
 status text not null default 'assigned' check(status in ('assigned','confirmed','declined','completed','cancelled')),
 created_at timestamptz not null default now(),
 unique(participation_id,starts_at)
);
alter table public.event_registrations add column if not exists person_id uuid references public.church_people(id) on delete set null;
alter table public.volunteer_interests add column if not exists person_id uuid references public.church_people(id) on delete set null;
create index if not exists event_registrations_person_idx on public.event_registrations(person_id);
create index if not exists volunteer_interests_person_idx on public.volunteer_interests(person_id);
create index ministry_participation_person_idx on public.ministry_participation(person_id);
create index ministry_shifts_date_idx on public.ministry_shifts(starts_at);
grant update(person_id) on public.event_registrations,public.volunteer_interests to authenticated;
-- Existing admin-only RLS policies on intake tables control linking.
do $$
declare tbl text;
begin
 foreach tbl in array array['ministry_teams','ministry_participation','ministry_shifts'] loop
  execute format('alter table public.%I enable row level security',tbl);
  execute format('revoke all on public.%I from anon, authenticated',tbl);
  execute format('grant select,insert,update on public.%I to authenticated',tbl);
  execute format('create policy "Church admin selects" on public.%I for select to authenticated using ((select public.is_event_admin(auth.uid())))',tbl);
  execute format('create policy "Church admin inserts" on public.%I for insert to authenticated with check ((select public.is_event_admin(auth.uid())))',tbl);
  execute format('create policy "Church admin updates" on public.%I for update to authenticated using ((select public.is_event_admin(auth.uid()))) with check ((select public.is_event_admin(auth.uid())))',tbl);
 end loop;
end $$;
commit;