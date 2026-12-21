-- Restricted ministry data. No staff are granted pastoral access automatically.
begin;
create schema if not exists pastoral_private;
revoke all on schema pastoral_private from public, anon, authenticated;
grant usage on schema pastoral_private to authenticated;

create table public.pastoral_care_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(length(trim(display_name)) between 1 and 120),
 role text not null check(role in ('pastor','caregiver'))
);
-- Non-exposed helper avoids recursive roster RLS. It checks the current identity
-- AND existing office authorization on every operation (not editable JWT metadata).
create function pastoral_private.care_role() returns text language sql stable security definer
 set search_path = '' as $$
 select p.role from public.pastoral_care_users p
 join public.event_admins a on a.user_id=p.user_id
 where p.user_id=auth.uid()
 $$;
revoke all on function pastoral_private.care_role() from public,anon,authenticated;
grant execute on function pastoral_private.care_role() to authenticated;

create table public.pastoral_care_cases (
 id uuid primary key default gen_random_uuid(),
 person_id uuid references public.church_people(id) on delete restrict,
 household_id uuid references public.church_households(id) on delete restrict,
 title text not null check(length(trim(title)) between 1 and 160),
 category text not null check(category in ('illness','bereavement','spiritual','family','hardship','homebound','visitor','transition','prayer','general')),
 status text not null default 'new' check(status in ('new','active','waiting','ongoing','resolved','archived')),
 priority text not null default 'normal' check(priority in ('normal','high')),
 assigned_to uuid references public.pastoral_care_users(user_id) on delete set null,
 confidentiality text not null default 'pastor' check(confidentiality in ('pastor','assigned')),
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index pastoral_case_assignee on public.pastoral_care_cases(assigned_to);
create index pastoral_case_person on public.pastoral_care_cases(person_id);
create index pastoral_case_household on public.pastoral_care_cases(household_id);
create trigger pastoral_case_updated before update on public.pastoral_care_cases
 for each row execute function public.set_event_updated_at();

create table public.pastoral_care_notes (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.pastoral_care_cases(id) on delete restrict,
 body text not null check(length(trim(body)) between 1 and 5000),
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
create index pastoral_note_case on public.pastoral_care_notes(case_id);
create table public.pastoral_care_tasks (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.pastoral_care_cases(id) on delete restrict,
 title text not null check(length(trim(title)) between 1 and 160),
 due_date date not null,
 status text not null default 'open' check(status in ('open','done')),
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
create index pastoral_task_case on public.pastoral_care_tasks(case_id);
create table public.pastoral_care_visits (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null references public.pastoral_care_cases(id) on delete restrict,
 visit_date date not null,
 kind text not null check(kind in ('home','hospital','nursing_home','phone','church','other')),
 status text not null default 'scheduled' check(status in ('scheduled','completed','cancelled')),
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
create index pastoral_visit_case on public.pastoral_care_visits(case_id);
create table public.pastoral_prayer_requests (
 id uuid primary key default gen_random_uuid(),
 full_name text not null default '' check(length(full_name)<=120),
 email text not null default '' check(length(email)<=254),
 message text not null check(length(trim(message)) between 1 and 5000),
 sharing_preference text not null default 'pastor' check(sharing_preference in ('pastor','prayer_team','congregation')),
 status text not null default 'new' check(status in ('new','reviewed','closed')),
 created_at timestamptz not null default now()
);

alter table public.pastoral_care_users enable row level security;
alter table public.pastoral_care_cases enable row level security;
alter table public.pastoral_care_notes enable row level security;
alter table public.pastoral_care_tasks enable row level security;
alter table public.pastoral_care_visits enable row level security;
alter table public.pastoral_prayer_requests enable row level security;
revoke all on public.pastoral_care_users,public.pastoral_care_cases,public.pastoral_care_notes,public.pastoral_care_tasks,public.pastoral_care_visits,public.pastoral_prayer_requests from public,anon,authenticated;
grant select on public.pastoral_care_users to authenticated;
grant select,insert on public.pastoral_care_cases,public.pastoral_care_notes,public.pastoral_care_tasks,public.pastoral_care_visits to authenticated;
grant update(title,category,status,priority,assigned_to,confidentiality,person_id,household_id) on public.pastoral_care_cases to authenticated;
grant update(status) on public.pastoral_care_tasks,public.pastoral_care_visits,public.pastoral_prayer_requests to authenticated;
grant select on public.pastoral_prayer_requests to authenticated;
grant insert(full_name,email,message,sharing_preference) on public.pastoral_prayer_requests to anon,authenticated;

create policy care_roster_read on public.pastoral_care_users for select to authenticated
 using ((select pastoral_private.care_role())='pastor' or ((select pastoral_private.care_role())='caregiver' and user_id=(select auth.uid())));
create policy care_cases_read on public.pastoral_care_cases for select to authenticated
 using ((select pastoral_private.care_role())='pastor' or ((select pastoral_private.care_role())='caregiver' and confidentiality='assigned' and assigned_to=(select auth.uid())));
create policy care_cases_create on public.pastoral_care_cases for insert to authenticated
 with check ((select pastoral_private.care_role())='pastor' and created_by=(select auth.uid()));
create policy care_cases_update on public.pastoral_care_cases for update to authenticated
 using ((select pastoral_private.care_role())='pastor') with check ((select pastoral_private.care_role())='pastor');
create policy care_notes_read on public.pastoral_care_notes for select to authenticated using ((select pastoral_private.care_role())='pastor');
create policy care_notes_create on public.pastoral_care_notes for insert to authenticated
 with check ((select pastoral_private.care_role())='pastor' and created_by=(select auth.uid()));

-- A child record inherits visibility from its parent, including reassignment and
-- confidentiality changes. There is no independent staff task or calendar copy.
create policy care_tasks_read on public.pastoral_care_tasks for select to authenticated
 using (exists (select 1 from public.pastoral_care_cases c where c.id=case_id));
create policy care_tasks_create on public.pastoral_care_tasks for insert to authenticated
 with check (created_by=(select auth.uid()) and exists (select 1 from public.pastoral_care_cases c where c.id=case_id));
create policy care_tasks_update on public.pastoral_care_tasks for update to authenticated
 using (exists (select 1 from public.pastoral_care_cases c where c.id=case_id))
 with check (exists (select 1 from public.pastoral_care_cases c where c.id=case_id));
create policy care_visits_read on public.pastoral_care_visits for select to authenticated
 using (exists (select 1 from public.pastoral_care_cases c where c.id=case_id));
create policy care_visits_create on public.pastoral_care_visits for insert to authenticated
 with check (created_by=(select auth.uid()) and exists (select 1 from public.pastoral_care_cases c where c.id=case_id));
create policy care_visits_update on public.pastoral_care_visits for update to authenticated
 using (exists (select 1 from public.pastoral_care_cases c where c.id=case_id))
 with check (exists (select 1 from public.pastoral_care_cases c where c.id=case_id));
create policy prayer_submit on public.pastoral_prayer_requests for insert to anon,authenticated with check (status='new');
create policy prayer_read on public.pastoral_prayer_requests for select to authenticated using ((select pastoral_private.care_role())='pastor');
create policy prayer_update on public.pastoral_prayer_requests for update to authenticated
 using ((select pastoral_private.care_role())='pastor') with check ((select pastoral_private.care_role())='pastor');
commit;
