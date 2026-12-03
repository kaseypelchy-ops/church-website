-- Applied to connected Salt & Light Church database.
create table public.ministry_handoffs (
 id uuid primary key default gen_random_uuid(),
 participation_id uuid not null unique references public.ministry_participation(id) on delete cascade,
 team_id uuid not null references public.ministry_teams(id),
 person_id uuid not null references public.church_people(id),
 status text not null default 'new' check (status in ('new','contacted','screening','ready','closed')),
 follow_up_notes text not null default '' check(length(follow_up_notes)<=1200),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index ministry_handoffs_team_status on public.ministry_handoffs(team_id,status,created_at desc);
alter table public.ministry_handoffs enable row level security;
revoke all on public.ministry_handoffs from anon;
grant select,insert,update on public.ministry_handoffs to authenticated;
create policy "Church admins see ministry handoffs" on public.ministry_handoffs for select to authenticated using ((select public.is_event_admin((select auth.uid()))));
create policy "Church admins create ministry handoffs" on public.ministry_handoffs for insert to authenticated with check (created_by=(select auth.uid()) and (select public.is_event_admin((select auth.uid()))));
create policy "Church admins update ministry handoffs" on public.ministry_handoffs for update to authenticated using ((select public.is_event_admin((select auth.uid())))) with check ((select public.is_event_admin((select auth.uid()))));
create function public.record_ministry_interest_handoff() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.status='interested' and auth.uid() is not null then
  insert into public.ministry_handoffs(participation_id,team_id,person_id,created_by)
  values(new.id,new.team_id,new.person_id,auth.uid())
  on conflict(participation_id) do nothing;
 end if;
 return new;
end $$;
revoke all on function public.record_ministry_interest_handoff() from public,anon;
create trigger ministry_interest_handoff_added after insert on public.ministry_participation
for each row execute function public.record_ministry_interest_handoff();

