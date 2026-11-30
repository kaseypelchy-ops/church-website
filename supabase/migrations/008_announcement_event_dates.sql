begin;
alter table public.church_announcements
 add column if not exists event_starts_on date,
 add column if not exists event_ends_on date;
do $$ begin
 if not exists (select 1 from pg_constraint where conname='announcement_event_date_window' and conrelid='public.church_announcements'::regclass) then
  alter table public.church_announcements add constraint announcement_event_date_window check(event_ends_on is null or (event_starts_on is not null and event_ends_on>=event_starts_on));
 end if;
end $$;
grant select(event_starts_on,event_ends_on) on public.church_announcements to anon;
commit;
