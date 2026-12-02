-- Applied to connected Salt & Light Church database.
create table public.church_office_tasks (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 3 and 160),
 details text not null default '' check(length(details)<=2000),
 area text not null default 'general' check(area in ('general','hospitality','volunteers','sunday','events','communications','people','missions','worship')),
 status text not null default 'open' check(status in ('open','in_progress','done')),
 priority text not null default 'normal' check(priority in ('normal','high')),
 due_date date,
 assigned_to uuid references auth.users(id) on delete set null,
 created_by uuid not null references auth.users(id),
 completed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index church_office_tasks_open_idx on public.church_office_tasks(status,due_date);
create index church_office_tasks_assignment_idx on public.church_office_tasks(assigned_to,status);
alter table public.church_office_tasks enable row level security;
revoke all on public.church_office_tasks from anon;
grant select,insert,update on public.church_office_tasks to authenticated;
create policy "Church staff view tasks" on public.church_office_tasks for select to authenticated using((select public.is_event_admin((select auth.uid()))));
create policy "Church staff create tasks" on public.church_office_tasks for insert to authenticated with check(created_by=(select auth.uid()) and (select public.is_event_admin((select auth.uid()))));
create policy "Church staff update tasks" on public.church_office_tasks for update to authenticated using((select public.is_event_admin((select auth.uid())))) with check((select public.is_event_admin((select auth.uid()))));

