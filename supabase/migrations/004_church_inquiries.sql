-- Contact inquiries: public submission, private staff review. Does not send email.
begin;
create table if not exists public.church_inquiries (
 id uuid primary key default gen_random_uuid(),
 full_name text not null check(length(trim(full_name)) between 2 and 120),
 email text not null check(length(email) between 5 and 254),
 subject text not null check(length(trim(subject)) between 2 and 160),
 message text not null check(length(trim(message)) between 10 and 5000),
 status text not null default 'new' check(status in ('new','in_progress','resolved')),
 staff_notes text not null default '' check(length(staff_notes) <= 5000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists church_inquiries_status_created on public.church_inquiries(status,created_at desc);
alter table public.church_inquiries enable row level security;
revoke all on public.church_inquiries from public,anon,authenticated;
-- Anonymous visitors can only supply the four public fields. They cannot read rows,
-- set status or notes, or change anything after submission.
grant insert(full_name,email,subject,message) on public.church_inquiries to anon;
grant select, update on public.church_inquiries to authenticated;
do $policy$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='church_inquiries' and policyname='Visitors submit inquiries') then
  create policy "Visitors submit inquiries" on public.church_inquiries for insert to anon
   with check(status='new' and staff_notes='');
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='church_inquiries' and policyname='Admins read inquiries') then
  create policy "Admins read inquiries" on public.church_inquiries for select to authenticated
   using ((select public.is_event_admin(auth.uid())));
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='church_inquiries' and policyname='Admins update inquiries') then
  create policy "Admins update inquiries" on public.church_inquiries for update to authenticated
   using ((select public.is_event_admin(auth.uid())))
   with check ((select public.is_event_admin(auth.uid())));
 end if;
end $policy$;
drop trigger if exists touch_church_inquiries on public.church_inquiries;
create trigger touch_church_inquiries before update on public.church_inquiries
 for each row execute function public.set_event_updated_at();
commit;
