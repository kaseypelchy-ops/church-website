-- Applied to connected Salt & Light Church Supabase.
-- Independent manuscript table prevents sermon writing autosave from overwriting service planning data.
create table public.church_sermon_manuscripts (
 sunday_date date primary key,
 content text not null default '',
 revision_checkpoint timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint sermon_manuscript_length check(char_length(content)<=100000)
);
create table public.church_sermon_revisions (
 id uuid primary key default gen_random_uuid(),
 sunday_date date not null references public.church_sermon_manuscripts(sunday_date) on delete cascade,
 content text not null,
 reason text not null default 'Auto-saved checkpoint',
 created_at timestamptz not null default now()
);
create index church_sermon_revisions_date_idx on public.church_sermon_revisions(sunday_date,created_at desc);
alter table public.church_sermon_manuscripts enable row level security;
alter table public.church_sermon_revisions enable row level security;
revoke all on public.church_sermon_manuscripts,public.church_sermon_revisions from anon,authenticated;
grant select,insert,update,delete on public.church_sermon_manuscripts,public.church_sermon_revisions to authenticated;
create policy "Admins read manuscripts" on public.church_sermon_manuscripts for select to authenticated using ((select public.is_event_admin((select auth.uid()))));
create policy "Admins create manuscripts" on public.church_sermon_manuscripts for insert to authenticated with check ((select public.is_event_admin((select auth.uid()))));
create policy "Admins update manuscripts" on public.church_sermon_manuscripts for update to authenticated using ((select public.is_event_admin((select auth.uid())))) with check ((select public.is_event_admin((select auth.uid()))));
create policy "Admins delete manuscripts" on public.church_sermon_manuscripts for delete to authenticated using ((select public.is_event_admin((select auth.uid()))));
create policy "Admins read sermon revisions" on public.church_sermon_revisions for select to authenticated using ((select public.is_event_admin((select auth.uid()))));
create policy "Admins create sermon revisions" on public.church_sermon_revisions for insert to authenticated with check ((select public.is_event_admin((select auth.uid()))));
create function public.capture_sermon_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.content is distinct from new.content and old.content<>'' and (old.revision_checkpoint is null or old.revision_checkpoint<now()-interval '10 minutes') then
  insert into public.church_sermon_revisions(sunday_date,content,reason) values(old.sunday_date,old.content,'Automatic checkpoint');
  new.revision_checkpoint:=now();
 end if;
 new.updated_at:=now();
 return new;
end
$$;
create trigger capture_sermon_revision before update of content on public.church_sermon_manuscripts for each row execute function public.capture_sermon_revision();
