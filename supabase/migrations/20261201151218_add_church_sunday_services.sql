-- Applied to Salt & Light Church Supabase project on 2026-12-01.
-- Private Sunday service planning; only approved event_admins may access rows.
create table if not exists public.church_sunday_services (
 id uuid primary key default gen_random_uuid(),
 sunday_date date not null unique,
 service_time text not null default '10:00 AM',
 sermon_title text not null default '',
 sermon_series text not null default '',
 speaker text not null default '',
 scripture text not null default '',
 summary text not null default '',
 service_notes text not null default '',
 order_of_service jsonb not null default '[]'::jsonb,
 livestream_url text not null default '',
 recording_url text not null default '',
 audio_url text not null default '',
 include_in_bulletin boolean not null default true,
 status text not null default 'draft' check(status in ('draft','ready')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint church_sunday_services_order_array check(jsonb_typeof(order_of_service)='array')
);
alter table public.church_sunday_services enable row level security;
revoke all on public.church_sunday_services from anon, authenticated;
grant select,insert,update,delete on public.church_sunday_services to authenticated;
create policy "Church admins read Sunday services" on public.church_sunday_services for select to authenticated using ((select public.is_event_admin((select auth.uid()))));
create policy "Church admins create Sunday services" on public.church_sunday_services for insert to authenticated with check ((select public.is_event_admin((select auth.uid()))));
create policy "Church admins update Sunday services" on public.church_sunday_services for update to authenticated using ((select public.is_event_admin((select auth.uid())))) with check ((select public.is_event_admin((select auth.uid()))));
create policy "Church admins delete Sunday services" on public.church_sunday_services for delete to authenticated using ((select public.is_event_admin((select auth.uid()))));
