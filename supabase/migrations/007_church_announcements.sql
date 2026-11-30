begin;
create table if not exists public.church_announcements (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 2 and 160),
 body text not null check(length(trim(body)) between 2 and 2500),
 category text not null default 'general' check(category in ('general','worship','ministry','missions','community','volunteers')),
 status text not null default 'draft' check(status in ('draft','published')),
 show_website boolean not null default false,
 show_bulletin boolean not null default true,
 starts_on date not null,
 ends_on date,
 link_url text not null default '' check(length(link_url)<=500),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint announcement_date_window check(ends_on is null or ends_on>=starts_on)
);
create index if not exists church_announcements_schedule on public.church_announcements(status,starts_on,ends_on);
alter table public.church_announcements enable row level security;
revoke all on public.church_announcements from public,anon,authenticated;
grant select(title,body,category,starts_on,ends_on,link_url,id) on public.church_announcements to anon;
grant select,insert,update,delete on public.church_announcements to authenticated;
create policy "Public reads active website announcements" on public.church_announcements for select to anon using (
 status='published' and show_website=true and starts_on <= current_date and (ends_on is null or ends_on>=current_date)
);
create policy "Church admins read announcements" on public.church_announcements for select to authenticated using ((select public.is_event_admin(auth.uid())));
create policy "Church admins create announcements" on public.church_announcements for insert to authenticated with check ((select public.is_event_admin(auth.uid())));
create policy "Church admins update announcements" on public.church_announcements for update to authenticated using ((select public.is_event_admin(auth.uid()))) with check ((select public.is_event_admin(auth.uid())));
create policy "Church admins delete announcements" on public.church_announcements for delete to authenticated using ((select public.is_event_admin(auth.uid())));
create trigger touch_church_announcements before update on public.church_announcements for each row execute function public.set_event_updated_at();
commit;