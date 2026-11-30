-- Run after 002_event_registrations.sql. Safe to rerun; existing registrations stay intact.
-- Email delivery is performed only by the server. This migration sends no messages.
begin;

alter table public.event_registrations add column if not exists cancelled_at timestamptz;

create table if not exists public.registration_confirmation_emails (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null unique references public.event_registrations(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'failed', 'cancelled', 'review')),
  snapshot jsonb not null default '{}'::jsonb,
  payload jsonb,
  claim_token uuid,
  claimed_at timestamptz,
  first_attempt_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  provider_message_id text,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
alter table public.registration_confirmation_emails enable row level security;
revoke all on public.registration_confirmation_emails from public, anon, authenticated;
grant select on public.registration_confirmation_emails to authenticated;
grant select, insert, update, delete on public.registration_confirmation_emails to service_role;
do $migration$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
    and tablename = 'registration_confirmation_emails' and policyname = 'Event admins read confirmations') then
    create policy "Event admins read confirmations" on public.registration_confirmation_emails
      for select to authenticated using ((select public.is_event_admin(auth.uid())));
  end if;
end
$migration$;

-- Private helper. Callers never choose the recipient or event details for a job.
create or replace function public.registration_confirmation_snapshot(p_registration_id uuid)
returns jsonb language sql volatile security definer set search_path = '' as $$
  select jsonb_build_object(
    'registration_id', r.id, 'event_id', e.id,
    'attendee_name', r.attendee_name, 'attendee_email', r.attendee_email,
    'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'location', e.location
  ) from public.event_registrations r join public.church_events e on e.id = r.event_id
  where r.id = p_registration_id;
$$;
revoke all on function public.registration_confirmation_snapshot(uuid) from public, anon, authenticated;

-- Keep the older admin check-in endpoint working during deployment, while also protecting
-- direct authenticated updates with the same invariants as the management RPC.
create or replace function public.validate_event_registration_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare job public.registration_confirmation_emails%rowtype;
begin
  new.attendee_name := trim(coalesce(new.attendee_name, ''));
  new.attendee_email := lower(trim(coalesce(new.attendee_email, '')));
  if length(new.attendee_name) not between 2 and 120
    or length(new.attendee_email) not between 5 and 254
    or new.attendee_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
    raise exception 'Invalid registration details' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id or new.event_id is distinct from old.event_id
      or new.created_at is distinct from old.created_at then
      raise exception 'Registration identity cannot be changed' using errcode = '22023';
    end if;
    if new.attendee_name is distinct from old.attendee_name
      or new.attendee_email is distinct from old.attendee_email
      or new.cancelled_at is distinct from old.cancelled_at then
      select * into job from public.registration_confirmation_emails
        where registration_id = old.id for update;
      if job.status = 'sending' and job.claimed_at > now() - interval '2 minutes' then
        raise exception 'A confirmation is being sent. Try again shortly.' using errcode = 'P0001';
      end if;
    end if;
    if old.cancelled_at is not null and new.cancelled_at is not null
      and new.checked_in_at is not null and new.checked_in_at is distinct from old.checked_in_at then
      raise exception 'Restore the registration before marking attendance' using errcode = '22023';
    end if;
    if old.cancelled_at is not null and new.cancelled_at is null then
      new.checked_in_at := null;
    end if;
  end if;
  if new.cancelled_at is not null then new.checked_in_at := null; end if;
  return new;
end;
$$;
revoke all on function public.validate_event_registration_change() from public, anon, authenticated;
drop trigger if exists validate_event_registration_change on public.event_registrations;
create trigger validate_event_registration_change before insert or update on public.event_registrations
  for each row execute function public.validate_event_registration_change();

create or replace function public.sync_registration_confirmation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.registration_confirmation_emails (registration_id, status, snapshot)
      values (new.id, case when new.cancelled_at is null then 'pending' else 'cancelled' end,
        public.registration_confirmation_snapshot(new.id));
  elsif new.attendee_email is distinct from old.attendee_email then
    -- A corrected recipient gets a new job/key. No message is sent by an edit.
    delete from public.registration_confirmation_emails where registration_id = new.id;
    insert into public.registration_confirmation_emails (registration_id, status, snapshot)
      values (new.id, case when new.cancelled_at is null then 'pending' else 'cancelled' end,
        public.registration_confirmation_snapshot(new.id));
  elsif new.cancelled_at is not null and old.cancelled_at is null then
    update public.registration_confirmation_emails
      set status = case when status = 'sent' then 'sent' else 'cancelled' end,
        claim_token = null, claimed_at = null
      where registration_id = new.id;
  elsif new.cancelled_at is null and old.cancelled_at is not null then
    update public.registration_confirmation_emails
      set status = case when status = 'cancelled' then 'pending' else status end,
        snapshot = case when first_attempt_at is null then public.registration_confirmation_snapshot(new.id) else snapshot end,
        claim_token = null, claimed_at = null
      where registration_id = new.id;
  elsif new.attendee_name is distinct from old.attendee_name then
    update public.registration_confirmation_emails
      set snapshot = public.registration_confirmation_snapshot(new.id)
      where registration_id = new.id and first_attempt_at is null;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_registration_confirmation() from public, anon, authenticated;
drop trigger if exists sync_registration_confirmation on public.event_registrations;
create trigger sync_registration_confirmation after insert or update on public.event_registrations
  for each row execute function public.sync_registration_confirmation();

do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.event_registrations'::regclass
    and conname = 'cancelled_registration_has_no_attendance') then
    alter table public.event_registrations add constraint cancelled_registration_has_no_attendance
      check (cancelled_at is null or checked_in_at is null);
  end if;
end
$migration$;

create or replace function public.manage_event_registration(
  p_event_id uuid, p_registration_id uuid, p_action text,
  p_name text default null, p_email text default null, p_attended boolean default null
) returns void language plpgsql security definer set search_path = '' as $$
declare registration public.event_registrations%rowtype;
begin
  if not coalesce(public.is_event_admin(auth.uid()), false) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('details', 'cancel', 'restore', 'attendance') then
    raise exception 'Invalid registration action' using errcode = '22023';
  end if;
  select * into registration from public.event_registrations
    where id = p_registration_id and event_id = p_event_id for update;
  if not found then raise exception 'Registration not found' using errcode = 'P0002'; end if;
  case p_action
    when 'details' then
      update public.event_registrations set attendee_name = p_name, attendee_email = p_email
        where id = registration.id;
    when 'cancel' then
      update public.event_registrations set cancelled_at = coalesce(cancelled_at, now()), checked_in_at = null
        where id = registration.id;
    when 'restore' then
      update public.event_registrations set cancelled_at = null where id = registration.id;
    when 'attendance' then
      if p_attended is null or registration.cancelled_at is not null then
        raise exception 'Only active registrations can be checked in' using errcode = '22023';
      end if;
      update public.event_registrations set checked_in_at = case when p_attended then now() else null end
        where id = registration.id;
  end case;
end;
$$;
revoke all on function public.manage_event_registration(uuid,uuid,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.manage_event_registration(uuid,uuid,text,text,text,boolean) to authenticated;

-- Only the trusted server may learn whether a new row was created. The anonymous wrapper
-- below still returns void for both new and duplicate submissions, including cancelled rows.
create or replace function public.register_for_church_event_with_confirmation(
  p_event_id uuid, p_name text, p_email text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  cleaned_name text := trim(coalesce(p_name, ''));
  cleaned_email text := lower(trim(coalesce(p_email, '')));
  registration_id uuid;
begin
  if length(cleaned_name) not between 2 and 120
    or length(cleaned_email) not between 5 and 254
    or cleaned_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
    raise exception 'Invalid registration details' using errcode = '22023';
  end if;
  if not exists (select 1 from public.church_events e where e.id = p_event_id
    and e.status = 'published' and e.registration_enabled and e.registration_url is null and e.starts_at > now()) then
    raise exception 'Event registration is closed' using errcode = '22023';
  end if;
  insert into public.event_registrations (event_id, attendee_name, attendee_email)
    values (p_event_id, cleaned_name, cleaned_email) on conflict do nothing returning id into registration_id;
  return registration_id;
end;
$$;
revoke all on function public.register_for_church_event_with_confirmation(uuid,text,text) from public, anon, authenticated;
grant execute on function public.register_for_church_event_with_confirmation(uuid,text,text) to service_role;

create or replace function public.register_for_church_event(p_event_id uuid, p_name text, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.register_for_church_event_with_confirmation(p_event_id, p_name, p_email);
end;
$$;
revoke all on function public.register_for_church_event(uuid,text,text) from public, anon, authenticated;
grant execute on function public.register_for_church_event(uuid,text,text) to anon, authenticated;

create or replace function public.claim_registration_confirmation(p_registration_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  registration public.event_registrations%rowtype;
  church_event public.church_events%rowtype;
  job public.registration_confirmation_emails%rowtype;
  lease uuid := gen_random_uuid();
begin
  -- All operations that touch both tables lock registration first, then its job.
  select * into registration from public.event_registrations where id = p_registration_id for update;
  if not found then raise exception 'Registration not found' using errcode = 'P0002'; end if;
  if registration.cancelled_at is not null then return null; end if;
  select * into church_event from public.church_events where id = registration.event_id;
  if church_event.status <> 'published' or church_event.starts_at <= now() then
    raise exception 'Confirmations require an upcoming published event' using errcode = '22023';
  end if;
  -- Existing attendees are queued only on an explicit server/admin request, never by migration.
  insert into public.registration_confirmation_emails (registration_id, snapshot)
    values (registration.id, public.registration_confirmation_snapshot(registration.id)) on conflict do nothing;
  select * into job from public.registration_confirmation_emails where registration_id = registration.id for update;
  if job.status in ('sent', 'cancelled', 'review') then return null; end if;
  if job.status = 'sending' and job.claimed_at > now() - interval '2 minutes' then return null; end if;
  -- Resend's deduplication lasts 24 hours. Leave a margin and require manual investigation
  -- instead of automatically replaying a possibly delivered message after that window.
  if job.first_attempt_at < now() - interval '23 hours' then
    update public.registration_confirmation_emails set status = 'review', last_error = 'delivery_unknown',
      claim_token = null, claimed_at = null where id = job.id;
    return null;
  end if;
  update public.registration_confirmation_emails set status = 'sending', claim_token = lease, claimed_at = now(),
    snapshot = case when payload is null then public.registration_confirmation_snapshot(registration.id) else snapshot end
    where id = job.id returning * into job;
  return jsonb_build_object('job_id', job.id, 'claim_token', lease, 'snapshot', job.snapshot, 'payload', job.payload);
end;
$$;
revoke all on function public.claim_registration_confirmation(uuid) from public, anon, authenticated;
grant execute on function public.claim_registration_confirmation(uuid) to service_role;

create or replace function public.prepare_registration_confirmation(p_job_id uuid, p_claim_token uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  registration_id uuid;
  registration public.event_registrations%rowtype;
  job public.registration_confirmation_emails%rowtype;
begin
  select q.registration_id into registration_id from public.registration_confirmation_emails q where q.id = p_job_id;
  if not found then raise exception 'Confirmation not found' using errcode = 'P0002'; end if;
  select * into registration from public.event_registrations r where r.id = registration_id for update;
  select * into job from public.registration_confirmation_emails where id = p_job_id for update;
  if not found or registration.cancelled_at is not null or job.status <> 'sending'
    or job.claim_token is distinct from p_claim_token or job.claimed_at <= now() - interval '2 minutes' then
    raise exception 'Confirmation claim expired' using errcode = 'P0001';
  end if;
  if job.first_attempt_at < now() - interval '23 hours' then
    update public.registration_confirmation_emails set status = 'review', last_error = 'delivery_unknown',
      claim_token = null, claimed_at = null where id = job.id;
    return null;
  end if;
  if job.payload is null then
    if p_payload is null or jsonb_typeof(p_payload) <> 'object'
      or jsonb_typeof(p_payload->'to') is distinct from 'array' then
      raise exception 'Invalid confirmation payload' using errcode = '22023';
    end if;
    if jsonb_array_length(p_payload->'to') <> 1
      or (p_payload->'to'->>0) is distinct from (job.snapshot->>'attendee_email')
      or nullif(p_payload->>'from', '') is null or nullif(p_payload->>'subject', '') is null
      or nullif(p_payload->>'text', '') is null then
      raise exception 'Invalid confirmation payload' using errcode = '22023';
    end if;
  end if;
  update public.registration_confirmation_emails
    set payload = coalesce(payload, p_payload), first_attempt_at = coalesce(first_attempt_at, now()), attempts = attempts + 1
    where id = job.id returning * into job;
  return job.payload;
end;
$$;
revoke all on function public.prepare_registration_confirmation(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.prepare_registration_confirmation(uuid,uuid,jsonb) to service_role;

create or replace function public.finish_registration_confirmation(
  p_job_id uuid, p_claim_token uuid, p_provider_message_id text default null, p_error text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.registration_confirmation_emails
    set status = case when nullif(p_provider_message_id, '') is not null then 'sent' else 'failed' end,
      provider_message_id = nullif(left(p_provider_message_id, 200), ''),
      sent_at = case when nullif(p_provider_message_id, '') is not null then now() else null end,
      last_error = case when nullif(p_provider_message_id, '') is not null then null
        when p_error in ('provider_rejected', 'provider_unavailable', 'storage_unavailable', 'delivery_unknown') then p_error
        else 'delivery_unknown' end,
      claim_token = null, claimed_at = null
    where id = p_job_id and status = 'sending' and claim_token = p_claim_token;
end;
$$;
revoke all on function public.finish_registration_confirmation(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.finish_registration_confirmation(uuid,uuid,text,text) to service_role;

notify pgrst, 'reload schema';
commit;
