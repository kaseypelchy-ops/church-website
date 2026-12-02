-- Personal display preferences only. Not role authorization.
create table public.church_office_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 workspace text not null default 'all'
 check (workspace in ('all','hospitality','people_bulletins','missions','worship')),
 updated_at timestamptz not null default now()
);
alter table public.church_office_preferences enable row level security;
revoke all on public.church_office_preferences from anon;
grant select,insert,update on public.church_office_preferences to authenticated;
create policy "Staff read own workspace" on public.church_office_preferences
 for select to authenticated using (user_id=(select auth.uid()) and (select public.is_event_admin((select auth.uid()))));
create policy "Staff create own workspace" on public.church_office_preferences
 for insert to authenticated with check (user_id=(select auth.uid()) and (select public.is_event_admin((select auth.uid()))));
create policy "Staff update own workspace" on public.church_office_preferences
 for update to authenticated using (user_id=(select auth.uid()) and (select public.is_event_admin((select auth.uid()))))
 with check (user_id=(select auth.uid()) and (select public.is_event_admin((select auth.uid()))));
