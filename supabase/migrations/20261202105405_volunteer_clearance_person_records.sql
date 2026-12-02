-- Private clearance verification metadata only. No SSNs, dates of birth,
-- investigation details, reports, or uploads are stored in this table.
create table public.church_volunteer_clearances (
 id uuid primary key default gen_random_uuid(),
 person_id uuid not null references public.church_people(id) on delete cascade,
 check_type text not null check(check_type in ('general','criminal','child_abuse','fbi','other')),
 status text not null default 'not_started' check(status in ('not_started','submitted','pending_review','verified','expired','not_approved')),
 submitted_on date,
 verified_on date,
 expires_on date,
 provider text not null default '' check(length(provider)<=120),
 external_reference text not null default '' check(length(external_reference)<=120),
 reviewed_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 unique(person_id,check_type),
 constraint verified_requires_date check(status<>'verified' or verified_on is not null),
 constraint valid_expiry check(expires_on is null or verified_on is null or expires_on>=verified_on)
);
alter table public.church_volunteer_clearances enable row level security;
revoke all on public.church_volunteer_clearances from anon;
grant select,insert,update on public.church_volunteer_clearances to authenticated;
create policy "Approved staff read volunteer clearance status" on public.church_volunteer_clearances
 for select to authenticated using ((select public.is_event_admin((select auth.uid()))));
create policy "Approved staff create volunteer clearance status" on public.church_volunteer_clearances
 for insert to authenticated with check ((select public.is_event_admin((select auth.uid()))));
create policy "Approved staff update volunteer clearance status" on public.church_volunteer_clearances
 for update to authenticated using ((select public.is_event_admin((select auth.uid()))))
 with check ((select public.is_event_admin((select auth.uid()))));
create index church_volunteer_clearances_person_idx on public.church_volunteer_clearances(person_id);
