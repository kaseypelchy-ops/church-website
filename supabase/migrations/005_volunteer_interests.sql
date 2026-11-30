-- Volunteer interest intake: public submit, approved church-admin review.
begin;
create table if not exists public.volunteer_interests (
 id uuid primary key default gen_random_uuid(),
 full_name text not null check(length(trim(full_name)) between 2 and 120),
 email text not null check(length(email) between 5 and 254),
 interest text not null check(interest in ('hospitality','children','worship','events','missions','other')),
 availability text not null default '' check(length(availability)<=250),
 message text not null default '' check(length(message)<=2000),
 status text not null default 'new' check(status in ('new','contacted','connected','closed')),
 staff_notes text not null default '' check(length(staff_notes)<=5000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists volunteer_interests_status_created_idx on public.volunteer_interests(status,created_at desc);
alter table public.volunteer_interests enable row level security;
revoke all on public.volunteer_interests from public,anon,authenticated;
grant insert(full_name,email,interest,availability,message) on public.volunteer_interests to anon;
grant select on public.volunteer_interests to authenticated;
grant update(status,staff_notes) on public.volunteer_interests to authenticated;
do $policy$ begin
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='volunteer_interests' and policyname='Public submits volunteer interest') then
  create policy "Public submits volunteer interest" on public.volunteer_interests for insert to anon
   with check(status='new' and staff_notes='');
 end if;
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='volunteer_interests' and policyname='Church admins view volunteer interest') then
  create policy "Church admins view volunteer interest" on public.volunteer_interests for select to authenticated
   using ((select public.is_event_admin(auth.uid())));
 end if;
 if not exists (select 1 from pg_policies where schemaname='public' and tablename='volunteer_interests' and policyname='Church admins update volunteer interest') then
  create policy "Church admins update volunteer interest" on public.volunteer_interests for update to authenticated
   using ((select public.is_event_admin(auth.uid()))) with check ((select public.is_event_admin(auth.uid())));
 end if;
end $policy$;
drop trigger if exists touch_volunteer_interests on public.volunteer_interests;
create trigger touch_volunteer_interests before update on public.volunteer_interests
 for each row execute function public.set_event_updated_at();
commit;
