begin;
create table public.church_bulletin_inserts (
 id uuid primary key default gen_random_uuid(),
 bulletin_id uuid references public.church_bulletins(id) on delete cascade,
 is_template boolean not null default false,
 title text not null check (char_length(trim(title)) between 2 and 150),
 size text not null check (size in ('full','half','quarter')),
 sides integer not null default 1 check (sides in (1,2)),
 status text not null default 'draft' check (status in ('draft','published')),
 blocks jsonb not null default '[]'::jsonb
   check (jsonb_typeof(blocks)='array' and jsonb_array_length(blocks)<=30 and pg_column_size(blocks)<=90000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint insert_template_link check ((is_template and bulletin_id is null) or (not is_template and bulletin_id is not null))
);
create index church_bulletin_inserts_bulletin_idx on public.church_bulletin_inserts(bulletin_id,created_at);
create index church_bulletin_inserts_templates_idx on public.church_bulletin_inserts(is_template,title);
alter table public.church_bulletin_inserts enable row level security;
revoke all on public.church_bulletin_inserts from public,anon,authenticated;
grant select,insert,update,delete on public.church_bulletin_inserts to authenticated;
create policy "Admins read inserts" on public.church_bulletin_inserts for select to authenticated using ((select public.is_event_admin(auth.uid())));
create policy "Admins create inserts" on public.church_bulletin_inserts for insert to authenticated with check ((select public.is_event_admin(auth.uid())));
create policy "Admins update inserts" on public.church_bulletin_inserts for update to authenticated using ((select public.is_event_admin(auth.uid()))) with check ((select public.is_event_admin(auth.uid())));
create policy "Admins delete inserts" on public.church_bulletin_inserts for delete to authenticated using ((select public.is_event_admin(auth.uid())));
create trigger touch_church_bulletin_inserts before update on public.church_bulletin_inserts for each row execute function public.set_event_updated_at();
commit;