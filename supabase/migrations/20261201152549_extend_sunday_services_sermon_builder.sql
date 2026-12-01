-- Applied to Salt & Light Church Supabase on 2026-12-01.
alter table public.church_sunday_services
 add column if not exists sermon_big_idea text not null default '',
 add column if not exists sermon_outline jsonb not null default '[]'::jsonb,
 add column if not exists supporting_scriptures jsonb not null default '[]'::jsonb,
 add column if not exists application_notes text not null default '',
 add column if not exists closing_prayer text not null default '';
alter table public.church_sunday_services add constraint church_sunday_services_outline_array check(jsonb_typeof(sermon_outline)='array');
alter table public.church_sunday_services add constraint church_sunday_services_scriptures_array check(jsonb_typeof(supporting_scriptures)='array');
