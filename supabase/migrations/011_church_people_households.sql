-- Members & Households v1. No public directory and no private children's records.
begin;
create table if not exists public.church_households (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(btrim(name)) between 2 and 120),
 email text not null default '' check(length(email)<=254),
 phone text not null default '' check(length(phone)<=40),
 address_line1 text not null default '' check(length(address_line1)<=180),
 address_line2 text not null default '' check(length(address_line2)<=180),
 city text not null default '' check(length(city)<=100),
 state text not null default '' check(length(state)<=80),
 postal_code text not null default '' check(length(postal_code)<=20),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.church_people (
 id uuid primary key default gen_random_uuid(),
 household_id uuid references public.church_households(id) on delete set null,
 first_name text not null check(length(btrim(first_name)) between 1 and 80),
 last_name text not null check(length(btrim(last_name)) between 1 and 80),
 email text not null default '' check(length(email)<=254),
 phone text not null default '' check(length(phone)<=40),
 person_status text not null default 'visitor' check(person_status in ('visitor','regular','member','inactive')),
 household_role text not null default 'other' check(household_role in ('primary','spouse','member','other')),
 communication_opt_in boolean not null default false,
 archived boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists church_people_name_idx on public.church_people(last_name,first_name);
create index if not exists church_people_household_idx on public.church_people(household_id);
create index if not exists church_households_name_idx on public.church_households(name);
alter table public.church_households enable row level security;
alter table public.church_people enable row level security;
revoke all on public.church_households,public.church_people from anon,authenticated;
grant select,insert,update on public.church_households,public.church_people to authenticated;
create policy "Approved church admins read households" on public.church_households
 for select to authenticated using((select public.is_event_admin(auth.uid())));
create policy "Approved church admins create households" on public.church_households
 for insert to authenticated with check((select public.is_event_admin(auth.uid())));
create policy "Approved church admins update households" on public.church_households
 for update to authenticated using((select public.is_event_admin(auth.uid())))
 with check((select public.is_event_admin(auth.uid())));
create policy "Approved church admins read people" on public.church_people
 for select to authenticated using((select public.is_event_admin(auth.uid())));
create policy "Approved church admins create people" on public.church_people
 for insert to authenticated with check((select public.is_event_admin(auth.uid())));
create policy "Approved church admins update people" on public.church_people
 for update to authenticated using((select public.is_event_admin(auth.uid())))
 with check((select public.is_event_admin(auth.uid())));
create trigger church_households_updated before update on public.church_households
 for each row execute function public.set_event_updated_at();
create trigger church_people_updated before update on public.church_people
 for each row execute function public.set_event_updated_at();
commit;