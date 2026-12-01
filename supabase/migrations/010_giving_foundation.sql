-- Finance data remains inaccessible to regular church administrators.
-- This migration must be applied to the verified Salt & Light Supabase project.
begin;
create table if not exists public.giving_finance_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check(role in ('finance_admin','treasurer','finance_viewer')),
 created_at timestamptz not null default now()
);
alter table public.giving_finance_users enable row level security;
revoke all on public.giving_finance_users from anon, authenticated;
grant select on public.giving_finance_users to authenticated;
create policy "Finance users read own membership" on public.giving_finance_users for select to authenticated
 using(user_id=(select auth.uid()));

create table if not exists public.giving_funds (
 id uuid primary key default gen_random_uuid(),
 external_fund_id text unique,
 name text not null,
 tax_deductible boolean not null default true,
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.giving_donors (
 id uuid primary key default gen_random_uuid(),
 tithely_person_id text unique,
 church_person_id uuid,
 display_name text not null,
 email text,
 created_at timestamptz not null default now()
);
create table if not exists public.giving_transactions (
 id uuid primary key default gen_random_uuid(),
 source text not null default 'tithely',
 external_transaction_id text not null,
 donor_id uuid references public.giving_donors(id),
 fund_id uuid references public.giving_funds(id),
 gift_date date not null,
 gross_amount numeric(14,2) not null check(gross_amount>=0),
 fee_amount numeric(14,2) check(fee_amount>=0),
 net_amount numeric(14,2),
 currency text not null default 'USD',
 status text not null default 'completed',
 source_batch_id uuid,
 created_at timestamptz not null default now(),
 unique(source,external_transaction_id)
);
create table if not exists public.giving_import_batches (
 id uuid primary key default gen_random_uuid(),
 source text not null default 'tithely_csv',
 filename text not null check(length(filename)<=200),
 status text not null default 'staged' check(status in ('staged','reviewed','rejected','imported','failed')),
 row_count integer not null default 0 check(row_count>=0),
 imported_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.giving_import_rows (
 id uuid primary key default gen_random_uuid(),
 batch_id uuid not null references public.giving_import_batches(id) on delete cascade,
 row_number integer not null,
 external_transaction_id text,
 gift_date date,
 gross_amount numeric(14,2),
 donor_name text,
 donor_email text,
 fund_name text,
 raw_data jsonb not null,
 validation_error text,
 unique(batch_id,row_number)
);
create table if not exists public.giving_statements (
 id uuid primary key default gen_random_uuid(),
 donor_id uuid not null references public.giving_donors(id),
 tax_year integer not null check(tax_year between 2000 and 2200),
 status text not null default 'draft' check(status in ('draft','reviewed','issued','superseded')),
 private_document_path text,
 approved_by uuid references auth.users(id),
 approved_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.giving_audit_log (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid references auth.users(id),
 action text not null,
 entity_type text not null,
 entity_id uuid,
 occurred_at timestamptz not null default now()
);
create index if not exists giving_transactions_date_idx on public.giving_transactions(gift_date);
create index if not exists giving_import_rows_batch_idx on public.giving_import_rows(batch_id);
alter table public.giving_transactions add constraint giving_transactions_batch_fk foreign key(source_batch_id) references public.giving_import_batches(id);

do $$
declare t text;
begin
 foreach t in array array['giving_funds','giving_donors','giving_transactions','giving_import_batches','giving_import_rows','giving_statements','giving_audit_log'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy "Finance read" on public.%I for select to authenticated using (exists(select 1 from public.giving_finance_users f where f.user_id=(select auth.uid())))',t);
 end loop;
end $$;
grant insert on public.giving_import_batches, public.giving_import_rows to authenticated;
create policy "Finance batch insert" on public.giving_import_batches for insert to authenticated
 with check(imported_by=(select auth.uid()) and exists(select 1 from public.giving_finance_users f where f.user_id=(select auth.uid()) and f.role in ('finance_admin','treasurer')));
create policy "Finance staged rows insert" on public.giving_import_rows for insert to authenticated
 with check(exists(select 1 from public.giving_import_batches b where b.id=batch_id and b.imported_by=(select auth.uid()))
 and exists(select 1 from public.giving_finance_users f where f.user_id=(select auth.uid()) and f.role in ('finance_admin','treasurer')));
-- No client-side permissions to modify the canonical ledger or finalized statements.
-- Finance users must be enrolled explicitly by the church's database owner.
commit;
