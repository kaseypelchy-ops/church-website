begin;
create table if not exists public.church_bulletins (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(trim(title)) between 2 and 150),
 sunday_date date not null,
 layout text not null default 'folded' check (layout in ('folded','letter')),
 status text not null default 'draft' check (status in ('draft','published')),
 blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks)='array' and pg_column_size(blocks) <= 100000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists church_bulletins_recent on public.church_bulletins(sunday_date desc,updated_at desc);
alter table public.church_bulletins enable row level security;
revoke all on public.church_bulletins from public,anon,authenticated;
grant select,insert,update,delete on public.church_bulletins to authenticated;
create policy "Admins read bulletins" on public.church_bulletins for select to authenticated using ((select public.is_event_admin(auth.uid())));
create policy "Admins create bulletins" on public.church_bulletins for insert to authenticated with check ((select public.is_event_admin(auth.uid())));
create policy "Admins update bulletins" on public.church_bulletins for update to authenticated using ((select public.is_event_admin(auth.uid()))) with check ((select public.is_event_admin(auth.uid())));
create policy "Admins delete bulletins" on public.church_bulletins for delete to authenticated using ((select public.is_event_admin(auth.uid())));
create trigger touch_church_bulletins before update on public.church_bulletins for each row execute function public.set_event_updated_at();
commit;