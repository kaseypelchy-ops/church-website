begin;
create schema if not exists office_private;
revoke all on schema office_private from public,anon,authenticated;
grant usage on schema office_private to authenticated;
create table public.church_office_access (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(length(trim(display_name)) between 1 and 120),
 role text not null check(role in ('system_admin','pastor','caregiver','office_staff','ministry_lead','hospitality','worship','finance')),
 active boolean not null default true,
 pastoral_test_access boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.church_office_access enable row level security;
revoke all on public.church_office_access from public,anon,authenticated;
grant select on public.church_office_access to authenticated;
-- Preserve every previously authorized office administrator and the explicitly approved
-- existing temporary pastoral test grant. New administrators never inherit pastoral access.
insert into public.church_office_access(user_id,display_name,role,pastoral_test_access)
 select a.user_id,coalesce(p.display_name,'Church Office Administrator'),'system_admin',p.user_id is not null
 from public.event_admins a left join public.pastoral_care_users p on p.user_id=a.user_id;

create function office_private.current_role() returns text language sql stable security definer set search_path='' as $$
 select role from public.church_office_access where user_id=auth.uid() and active
 $$;
create function office_private.has_permission(permission text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(case
  when permission='office' then office_private.current_role() is not null
  when permission='admin' then office_private.current_role()='system_admin'
  when permission='finance' then office_private.current_role()='finance'
  when permission='pastoral' then office_private.current_role() in ('pastor','caregiver') or exists(select 1 from public.church_office_access where user_id=auth.uid() and active and role='system_admin' and pastoral_test_access)
  when permission in ('people_read','people_write','events','registration_read','inquiries','communications','sunday','sermons','media','ministries','volunteers','clearances','hospitality','tasks') then
   office_private.current_role()='system_admin' or
   (office_private.current_role()='office_staff' and permission<>'sermons') or
   (office_private.current_role()='pastor' and permission in ('people_read','sunday','sermons','media')) or
   (office_private.current_role()='ministry_lead' and permission in ('people_read','registration_read','ministries','volunteers')) or
   (office_private.current_role()='hospitality' and permission='hospitality') or
   (office_private.current_role()='worship' and permission in ('sunday','media'))
  else false end,false)
 $$;
revoke all on function office_private.current_role(),office_private.has_permission(text) from public,anon,authenticated;
grant execute on function office_private.current_role(),office_private.has_permission(text) to authenticated;
create policy office_access_self on public.church_office_access for select to authenticated using (user_id=(select auth.uid()) and active);
-- Append-only permission change history; no pastoral record content is recorded.
create table public.church_office_access_log (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid,
 target_id uuid not null,
 previous_role text,
 new_role text not null,
 previous_active boolean,
 new_active boolean not null,
 previous_pastoral_test_access boolean,
 new_pastoral_test_access boolean not null,
 changed_at timestamptz not null default now()
);
alter table public.church_office_access_log enable row level security;
revoke all on public.church_office_access_log from public,anon,authenticated;
grant select on public.church_office_access_log to authenticated;
create policy office_access_log_admin_read on public.church_office_access_log for select to authenticated using ((select office_private.has_permission('admin')));
create index office_access_log_time on public.church_office_access_log(changed_at desc);
create function office_private.log_access_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.church_office_access_log(actor_id,target_id,new_role,new_active,new_pastoral_test_access) values(auth.uid(),new.user_id,new.role,new.active,new.pastoral_test_access);
 elsif old.role is distinct from new.role or old.active is distinct from new.active or old.pastoral_test_access is distinct from new.pastoral_test_access then
  insert into public.church_office_access_log(actor_id,target_id,previous_role,new_role,previous_active,new_active,previous_pastoral_test_access,new_pastoral_test_access) values(auth.uid(),new.user_id,old.role,new.role,old.active,new.active,old.pastoral_test_access,new.pastoral_test_access);
 end if;
 return new;
end $$;
revoke all on function office_private.log_access_change() from public,anon,authenticated;
create trigger office_access_audit after insert or update on public.church_office_access for each row execute function office_private.log_access_change();
-- Legacy helper becomes restricted to active system administrators, never a general staff membership test.
create or replace function public.is_event_admin(target_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(target_id=auth.uid() and office_private.has_permission('admin'),false)
 $$;
-- Retain the separate confidential roster for assignment FK/history and the temporary approved test account.
create or replace function pastoral_private.care_role() returns text language sql stable security definer set search_path='' as $$
 select p.role from public.pastoral_care_users p join public.church_office_access a on a.user_id=p.user_id
 where p.user_id=auth.uid() and a.active and (a.role=p.role or (a.role='system_admin' and a.pastoral_test_access))
 $$;
-- Caregivers only need people and households associated with their own visible cases.
create policy "Assigned caregiver reads linked people" on public.church_people for select to authenticated
 using ((select pastoral_private.care_role())='caregiver' and exists(select 1 from public.pastoral_care_cases c where c.person_id=church_people.id));
create policy "Assigned caregiver reads linked households" on public.church_households for select to authenticated
 using ((select pastoral_private.care_role())='caregiver' and exists(select 1 from public.pastoral_care_cases c where c.household_id=church_households.id));

-- The private functions enforce authorization at execution; the public wrappers
-- are invoker functions, not unrestricted SECURITY DEFINER RPC endpoints.
create function office_private.list_staff() returns table(user_id uuid,email text,display_name text,role text,active boolean,pastoral_test_access boolean) language plpgsql security definer set search_path='' as $$
begin
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 return query select a.user_id,u.email::text,a.display_name,a.role,a.active,a.pastoral_test_access from public.church_office_access a join auth.users u on u.id=a.user_id order by a.display_name;
end $$;
create function office_private.assign_staff(account_email text, staff_name text, staff_role text, staff_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 if staff_role not in ('system_admin','pastor','caregiver','office_staff','ministry_lead','hospitality','worship','finance') or staff_role is null or staff_active is null or length(trim(coalesce(staff_name,''))) not between 1 and 120 then raise exception 'Invalid role or name'; end if;
 select id into target from auth.users where lower(email)=lower(trim(account_email)) and email_confirmed_at is not null;
 if target is null then raise exception 'No verified account found'; end if;
 if target=auth.uid() then raise exception 'You cannot change your own role or deactivate your own account'; end if;
 -- Serialize administrator role changes and re-check caller after acquiring the lock.
 lock table public.church_office_access in share row exclusive mode;
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 insert into public.church_office_access(user_id,display_name,role,active) values(target,trim(staff_name),staff_role,staff_active)
 on conflict(user_id) do update set display_name=excluded.display_name,role=excluded.role,active=excluded.active,pastoral_test_access=false,updated_at=now();
 if staff_role in ('pastor','caregiver') then
  insert into public.pastoral_care_users(user_id,display_name,role) values(target,trim(staff_name),staff_role)
  on conflict(user_id) do update set display_name=excluded.display_name,role=excluded.role;
 end if;
end $$;
create function office_private.revoke_test_access(target uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 update public.church_office_access set pastoral_test_access=false,updated_at=now() where user_id=target;
end $$;
revoke all on function office_private.list_staff(),office_private.assign_staff(text,text,text,boolean),office_private.revoke_test_access(uuid) from public,anon,authenticated;
grant execute on function office_private.list_staff(),office_private.assign_staff(text,text,text,boolean),office_private.revoke_test_access(uuid) to authenticated;
create function public.church_office_list_staff() returns table(user_id uuid,email text,display_name text,role text,active boolean,pastoral_test_access boolean) language sql security invoker set search_path='' as $$select * from office_private.list_staff()$$;
create function public.church_office_assign_staff(account_email text,staff_name text,staff_role text,staff_active boolean) returns void language sql security invoker set search_path='' as $$select office_private.assign_staff(account_email,staff_name,staff_role,staff_active)$$;
create function public.church_office_revoke_test_access(target uuid) returns void language sql security invoker set search_path='' as $$select office_private.revoke_test_access(target)$$;
revoke all on function public.church_office_list_staff(),public.church_office_assign_staff(text,text,text,boolean),public.church_office_revoke_test_access(uuid) from public,anon,authenticated;
grant execute on function public.church_office_list_staff(),public.church_office_assign_staff(text,text,text,boolean),public.church_office_revoke_test_access(uuid) to authenticated;
alter policy "Church admins create announcements" on "public"."church_announcements" with check (( SELECT office_private.has_permission('communications')));
alter policy "Church admins delete announcements" on "public"."church_announcements" using (( SELECT office_private.has_permission('communications')));
alter policy "Church admins read announcements" on "public"."church_announcements" using (( SELECT office_private.has_permission('communications')));
alter policy "Church admins update announcements" on "public"."church_announcements" using (( SELECT office_private.has_permission('communications'))) with check (( SELECT office_private.has_permission('communications')));
alter policy "Admins create inserts" on "public"."church_bulletin_inserts" with check (( SELECT office_private.has_permission('sunday')));
alter policy "Admins delete inserts" on "public"."church_bulletin_inserts" using (( SELECT office_private.has_permission('sunday')));
alter policy "Admins read inserts" on "public"."church_bulletin_inserts" using (( SELECT office_private.has_permission('sunday')));
alter policy "Admins update inserts" on "public"."church_bulletin_inserts" using (( SELECT office_private.has_permission('sunday'))) with check (( SELECT office_private.has_permission('sunday')));
alter policy "Admins create bulletins" on "public"."church_bulletins" with check (( SELECT office_private.has_permission('sunday')));
alter policy "Admins delete bulletins" on "public"."church_bulletins" using (( SELECT office_private.has_permission('sunday')));
alter policy "Admins read bulletins" on "public"."church_bulletins" using (( SELECT office_private.has_permission('sunday')));
alter policy "Admins update bulletins" on "public"."church_bulletins" using (( SELECT office_private.has_permission('sunday'))) with check (( SELECT office_private.has_permission('sunday')));
alter policy "Admins delete events" on "public"."church_events" using (( SELECT office_private.has_permission('events')));
alter policy "Admins insert events" on "public"."church_events" with check (( SELECT office_private.has_permission('events')));
alter policy "Admins read all events" on "public"."church_events" using (( SELECT office_private.has_permission('events')));
alter policy "Admins update events" on "public"."church_events" using (( SELECT office_private.has_permission('events'))) with check (( SELECT office_private.has_permission('events')));
alter policy "Approved church admins create households" on "public"."church_households" with check (( SELECT office_private.has_permission('people_write')));
alter policy "Approved church admins read households" on "public"."church_households" using (( SELECT office_private.has_permission('people_read')));
alter policy "Approved church admins update households" on "public"."church_households" using (( SELECT office_private.has_permission('people_write'))) with check (( SELECT office_private.has_permission('people_write')));
alter policy "Admins read inquiries" on "public"."church_inquiries" using (( SELECT office_private.has_permission('inquiries')));
alter policy "Admins update inquiries" on "public"."church_inquiries" using (( SELECT office_private.has_permission('inquiries'))) with check (( SELECT office_private.has_permission('inquiries')));
alter policy "Staff create own workspace" on "public"."church_office_preferences" with check (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT office_private.has_permission('office'))));
alter policy "Staff read own workspace" on "public"."church_office_preferences" using (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT office_private.has_permission('office'))));
alter policy "Staff update own workspace" on "public"."church_office_preferences" using (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT office_private.has_permission('office')))) with check (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT office_private.has_permission('office'))));
alter policy "Church staff create tasks" on "public"."church_office_tasks" with check (((created_by = ( SELECT auth.uid() AS uid)) AND ( SELECT office_private.has_permission('tasks'))));
alter policy "Church staff update tasks" on "public"."church_office_tasks" using (( SELECT office_private.has_permission('tasks'))) with check (( SELECT office_private.has_permission('tasks')));
alter policy "Church staff view tasks" on "public"."church_office_tasks" using (( SELECT office_private.has_permission('tasks')));
alter policy "Approved church admins create people" on "public"."church_people" with check (( SELECT office_private.has_permission('people_write')));
alter policy "Approved church admins read people" on "public"."church_people" using (( SELECT office_private.has_permission('people_read')));
alter policy "Approved church admins update people" on "public"."church_people" using (( SELECT office_private.has_permission('people_write'))) with check (( SELECT office_private.has_permission('people_write')));
alter policy "Admins create manuscripts" on "public"."church_sermon_manuscripts" with check (( SELECT office_private.has_permission('sermons')));
alter policy "Admins delete manuscripts" on "public"."church_sermon_manuscripts" using (( SELECT office_private.has_permission('sermons')));
alter policy "Admins read manuscripts" on "public"."church_sermon_manuscripts" using (( SELECT office_private.has_permission('sermons')));
alter policy "Admins update manuscripts" on "public"."church_sermon_manuscripts" using (( SELECT office_private.has_permission('sermons'))) with check (( SELECT office_private.has_permission('sermons')));
alter policy "Admins create sermon revisions" on "public"."church_sermon_revisions" with check (( SELECT office_private.has_permission('sermons')));
alter policy "Admins read sermon revisions" on "public"."church_sermon_revisions" using (( SELECT office_private.has_permission('sermons')));
alter policy "Church admins create Sunday services" on "public"."church_sunday_services" with check (( SELECT office_private.has_permission('sunday')));
alter policy "Church admins delete Sunday services" on "public"."church_sunday_services" using (( SELECT office_private.has_permission('sunday')));
alter policy "Church admins read Sunday services" on "public"."church_sunday_services" using (( SELECT office_private.has_permission('sunday')));
alter policy "Church admins update Sunday services" on "public"."church_sunday_services" using (( SELECT office_private.has_permission('sunday'))) with check (( SELECT office_private.has_permission('sunday')));
alter policy "Approved staff create volunteer clearance status" on "public"."church_volunteer_clearances" with check (( SELECT office_private.has_permission('clearances')));
alter policy "Approved staff read volunteer clearance status" on "public"."church_volunteer_clearances" using (( SELECT office_private.has_permission('clearances')));
alter policy "Approved staff update volunteer clearance status" on "public"."church_volunteer_clearances" using (( SELECT office_private.has_permission('clearances'))) with check (( SELECT office_private.has_permission('clearances')));
alter policy "Event admins check in attendees" on "public"."event_registrations" using (( SELECT office_private.has_permission('events'))) with check (( SELECT office_private.has_permission('events')));
alter policy "Event admins read registrations" on "public"."event_registrations" using (( SELECT office_private.has_permission('registration_read')));
alter policy "Church admins add hospitality inventory" on "public"."hospitality_inventory_items" with check (((quantity = 0) AND ( SELECT office_private.has_permission('hospitality'))));
alter policy "Church admins edit hospitality inventory" on "public"."hospitality_inventory_items" using (( SELECT office_private.has_permission('hospitality'))) with check (( SELECT office_private.has_permission('hospitality')));
alter policy "Church admins view hospitality inventory" on "public"."hospitality_inventory_items" using (( SELECT office_private.has_permission('hospitality')));
alter policy "Church admins view inventory changes" on "public"."hospitality_inventory_movements" using (( SELECT office_private.has_permission('hospitality')));
alter policy "Church admins create ministry handoffs" on "public"."ministry_handoffs" with check (((created_by = ( SELECT auth.uid() AS uid)) AND ( SELECT office_private.has_permission('ministries'))));
alter policy "Church admins see ministry handoffs" on "public"."ministry_handoffs" using (( SELECT office_private.has_permission('ministries')));
alter policy "Church admins update ministry handoffs" on "public"."ministry_handoffs" using (( SELECT office_private.has_permission('ministries'))) with check (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin inserts" on "public"."ministry_participation" with check (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin selects" on "public"."ministry_participation" using (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin updates" on "public"."ministry_participation" using (( SELECT office_private.has_permission('ministries'))) with check (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin inserts" on "public"."ministry_shifts" with check (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin selects" on "public"."ministry_shifts" using (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin updates" on "public"."ministry_shifts" using (( SELECT office_private.has_permission('ministries'))) with check (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin inserts" on "public"."ministry_teams" with check (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin selects" on "public"."ministry_teams" using (( SELECT office_private.has_permission('ministries')));
alter policy "Church admin updates" on "public"."ministry_teams" using (( SELECT office_private.has_permission('ministries'))) with check (( SELECT office_private.has_permission('ministries')));
alter policy "Event admins read confirmations" on "public"."registration_confirmation_emails" using (( SELECT office_private.has_permission('events')));
alter policy "Church admins update volunteer interest" on "public"."volunteer_interests" using (( SELECT office_private.has_permission('volunteers'))) with check (( SELECT office_private.has_permission('volunteers')));
alter policy "Church admins view volunteer interest" on "public"."volunteer_interests" using (( SELECT office_private.has_permission('volunteers')));
alter policy "Church media admins list" on "storage"."objects" using (((bucket_id = 'church-media'::text) AND ( SELECT office_private.has_permission('media'))));
alter policy "Church media admins remove" on "storage"."objects" using (((bucket_id = 'church-media'::text) AND ( SELECT office_private.has_permission('media'))));
alter policy "Church media admins upload" on "storage"."objects" with check (((bucket_id = 'church-media'::text) AND ( SELECT office_private.has_permission('media'))));
CREATE OR REPLACE FUNCTION public.adjust_hospitality_inventory(p_item_id uuid, p_delta integer, p_note text DEFAULT ''::text)
 RETURNS hospitality_inventory_items
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_item public.hospitality_inventory_items;
begin
 if auth.uid() is null or not office_private.has_permission('hospitality') then raise exception 'Not authorized'; end if;
 if p_delta is null or p_delta = 0 or abs(p_delta) > 100000 or length(coalesce(p_note,''))>250 then raise exception 'Invalid stock change'; end if;
 select * into v_item from public.hospitality_inventory_items where id=p_item_id and active for update;
 if not found then raise exception 'Item not found'; end if;
 if v_item.quantity+p_delta < 0 then raise exception 'Not enough stock'; end if;
 update public.hospitality_inventory_items set quantity=quantity+p_delta,updated_at=now() where id=p_item_id returning * into v_item;
 insert into public.hospitality_inventory_movements(item_id,change_amount,quantity_after,note,actor_id)
 values(p_item_id,p_delta,v_item.quantity,coalesce(p_note,''),auth.uid());
 return v_item;
end $function$;
CREATE OR REPLACE FUNCTION public.church_import_congregation(p_rows jsonb, p_dry_run boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
 row_data jsonb; idx integer:=0; person_id uuid; household_id uuid; team_id uuid; matched integer;
 given text; family text; mail text; person_phone text; status_value text; household_name text;
 household_role_value text; consent text; household_mail text; household_phone text; addr1 text;
 addr2 text; town text; region text; postcode text; team_names text; team_name text; team_category text;
 team_role_value text; member_status text;
 people_created integer:=0; people_updated integer:=0; people_matched integer:=0;
 households_created integer:=0; households_matched integer:=0;
 teams_created integer:=0; teams_matched integer:=0; assignments_created integer:=0; assignments_matched integer:=0;
 row_actions jsonb:='[]'::jsonb; action text; seen_households text[]:='{}'; seen_teams text[]:='{}';
 seen_people text[]:='{}'; key text; teams_data jsonb; team_action text; assigned_count integer;
 begin
 if (select auth.uid()) is null or not (select office_private.has_permission('people_write')) then
  raise exception 'Church administrator permission required' using errcode='42501';
 end if;
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>250 then
  raise exception 'Provide between 1 and 250 validated CSV rows' using errcode='22023';
 end if;
 -- Lock makes concurrent imports run serially, preventing duplicate household/team creation.
 if not p_dry_run then perform pg_catalog.pg_advisory_xact_lock(821447,26011); end if;
 for row_data in select value from jsonb_array_elements(p_rows) loop
  idx:=idx+1; person_id:=null;household_id:=null;team_id:=null;
  given:=btrim(coalesce(row_data->>'first_name',''));
  family:=btrim(coalesce(row_data->>'last_name',''));
  mail:=lower(btrim(coalesce(row_data->>'email','')));
  person_phone:=btrim(coalesce(row_data->>'phone',''));
  status_value:=coalesce(nullif(row_data->>'person_status',''),'member');
  household_name:=btrim(coalesce(row_data->>'household_name',''));
  household_role_value:=coalesce(nullif(row_data->>'household_role',''),'other');
  consent:=coalesce(row_data->>'communication_opt_in','');
  household_mail:=lower(btrim(coalesce(row_data->>'household_email','')));
  household_phone:=btrim(coalesce(row_data->>'household_phone',''));
  addr1:=btrim(coalesce(row_data->>'address_line1',''));
  addr2:=btrim(coalesce(row_data->>'address_line2',''));
  town:=btrim(coalesce(row_data->>'city',''));
  region:=btrim(coalesce(row_data->>'state',''));
  postcode:=btrim(coalesce(row_data->>'postal_code',''));
  team_names:=btrim(coalesce(row_data->>'teams',''));
  team_category:=coalesce(nullif(row_data->>'team_category',''),'general');
  team_role_value:=coalesce(nullif(row_data->>'team_role',''),'volunteer');
  member_status:=coalesce(nullif(row_data->>'participation_status',''),'active');
  if length(given)<1 or length(given)>80 or length(family)<1 or length(family)>80
     or length(mail)>254 or length(person_phone)>40 or length(household_name)>120
     or length(household_mail)>254 or length(household_phone)>40 or length(addr1)>180
     or length(addr2)>180 or length(town)>100 or length(region)>80 or length(postcode)>20
     or length(team_role_value)<2 or length(team_role_value)>60
     or status_value not in ('visitor','regular','member','inactive')
     or household_role_value not in ('primary','spouse','member','other')
     or team_category not in ('hospitality','worship','events','missions','general')
     or member_status not in ('interested','active','inactive')
     or consent not in ('','yes','no')
     or (mail='' and household_name='')
     or (mail<>'' and mail !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
     or (household_mail<>'' and household_mail !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
  then raise exception 'Invalid fields at CSV row %',idx using errcode='22023'; end if;
  key:=case when mail<>'' then 'email:'||mail else 'person:'||lower(given||'|'||family||'|'||household_name) end;
  if key=any(seen_people) then raise exception 'Duplicate person within CSV at row %',idx using errcode='22023'; end if;
  seen_people:=array_append(seen_people,key);
  if household_name<>'' then
   select count(*),(array_agg(id order by id))[1] into matched,household_id from public.church_households where lower(btrim(name))=lower(household_name);
   if matched>1 then raise exception 'Ambiguous household name at CSV row %',idx using errcode='22023'; end if;
   if matched=0 then
    if not lower(household_name)=any(seen_households) then
     households_created:=households_created+1;seen_households:=array_append(seen_households,lower(household_name));
     if not p_dry_run then
      insert into public.church_households(name,email,phone,address_line1,address_line2,city,state,postal_code,active)
      values(household_name,household_mail,household_phone,addr1,addr2,town,region,postcode,true) returning id into household_id;
     end if;
    else
     if not p_dry_run then
      select id into household_id from public.church_households where lower(btrim(name))=lower(household_name) limit 1;
     end if;
    end if;
   else households_matched:=households_matched+1; end if;
  end if;
  if mail<>'' then
   select count(*),(array_agg(id order by id))[1] into matched,person_id from public.church_people where lower(btrim(email))=mail;
   if matched>1 then raise exception 'Multiple people have the email at CSV row %',idx using errcode='22023';end if;
   if matched=1 and exists(select 1 from public.church_people where id=person_id and
    (lower(btrim(first_name))<>lower(given) or lower(btrim(last_name))<>lower(family)))
   then raise exception 'Email belongs to a different name at CSV row %',idx using errcode='22023';end if;
  else
   select count(*),(array_agg(p.id order by p.id))[1] into matched,person_id from public.church_people p
    join public.church_households h on h.id=p.household_id
    where lower(btrim(p.first_name))=lower(given) and lower(btrim(p.last_name))=lower(family)
      and lower(btrim(h.name))=lower(household_name);
   if matched>1 then raise exception 'Ambiguous person without email at CSV row %',idx using errcode='22023';end if;
  end if;
  if matched=0 then
   people_created:=people_created+1;action:='create';
   if not p_dry_run then
    insert into public.church_people(first_name,last_name,email,phone,person_status,household_role,household_id,communication_opt_in,archived)
    values(given,family,mail,person_phone,status_value,household_role_value,household_id,consent='yes',false)
    returning id into person_id;
   end if;
  else
   action:='match';people_matched:=people_matched+1;
   if household_id is not null and exists(select 1 from public.church_people p where p.id=person_id and p.household_id is not null and p.household_id<>household_id)
   then raise exception 'Person belongs to a different household at CSV row %',idx using errcode='22023';end if;
   -- Existing records only receive missing contact details and household links.
   -- Do not overwrite existing membership decisions or communication consent.
   if not p_dry_run then
    update public.church_people p set
      email=case when p.email='' then mail else p.email end,
      phone=case when p.phone='' then person_phone else p.phone end,
      household_id=coalesce(p.household_id,household_id),
      updated_at=now()
    where p.id=person_id;
    people_updated:=people_updated+1;
   end if;
  end if;
  teams_data:='[]'::jsonb;assigned_count:=0;
  if team_names<>'' then
   for team_name in select btrim(value) from unnest(string_to_array(team_names,';')) as value loop
    if length(team_name)<2 or length(team_name)>100 then raise exception 'Invalid team name at CSV row %',idx using errcode='22023';end if;
    select count(*),(array_agg(id order by id))[1] into matched,team_id from public.ministry_teams where lower(btrim(name))=lower(team_name);
    if matched>1 then raise exception 'Ambiguous ministry team at CSV row %',idx using errcode='22023';end if;
    if matched=0 then
     team_action:='create';
     if not lower(team_name)=any(seen_teams) then
      teams_created:=teams_created+1;seen_teams:=array_append(seen_teams,lower(team_name));
      if not p_dry_run then
       insert into public.ministry_teams(name,category,description,active)
       values(team_name,team_category,'',true) returning id into team_id;
      end if;
     else
      if not p_dry_run then select id into team_id from public.ministry_teams where lower(btrim(name))=lower(team_name) limit 1; end if;
     end if;
    else team_action:='match';teams_matched:=teams_matched+1;end if;
    teams_data:=teams_data||jsonb_build_array(jsonb_build_object('name',team_name,'action',team_action));
    if p_dry_run then
     if person_id is not null and team_id is not null and exists(select 1 from public.ministry_participation mp where mp.team_id=team_id and mp.person_id=person_id) then
      assignments_matched:=assignments_matched+1;
     else assignments_created:=assignments_created+1; end if;
    elsif not exists(select 1 from public.ministry_participation mp where mp.team_id=team_id and mp.person_id=person_id) then
     insert into public.ministry_participation(team_id,person_id,team_role,status)
      values(team_id,person_id,team_role_value,member_status);
     assignments_created:=assignments_created+1;
    else assignments_matched:=assignments_matched+1;end if;
    assigned_count:=assigned_count+1;
   end loop;
  end if;
  row_actions:=row_actions||jsonb_build_array(jsonb_build_object('row',idx,'name',given||' '||family,'person',action,
    'household',household_name,'teams',teams_data,'assignments',assigned_count));
 end loop;
 return jsonb_build_object('dry_run',p_dry_run,'people_created',people_created,'people_matched',people_matched,
   'people_updated',people_updated,'households_created',households_created,'households_matched',households_matched,
   'teams_created',teams_created,'teams_matched',teams_matched,
   'assignments_created',assignments_created,'assignments_matched',assignments_matched,'rows',row_actions);
end $function$;
CREATE OR REPLACE FUNCTION public.manage_event_registration(p_event_id uuid, p_registration_id uuid, p_action text, p_name text DEFAULT NULL::text, p_email text DEFAULT NULL::text, p_attended boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare registration public.event_registrations%rowtype;
begin
  if not coalesce(office_private.has_permission('events'), false) then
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
$function$;
CREATE OR REPLACE FUNCTION public.submit_ministry_handoff(p_person_id uuid, p_team_id uuid, p_role text DEFAULT 'volunteer'::text, p_note text DEFAULT ''::text)
 RETURNS ministry_handoffs
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_member public.ministry_participation; v_handoff public.ministry_handoffs;
begin
 if auth.uid() is null or not office_private.has_permission('ministries') then raise exception 'Church staff access required'; end if;
 if length(trim(coalesce(p_role,'')))<2 or length(trim(p_role))>60 or length(coalesce(p_note,''))>1200 then raise exception 'Invalid volunteer role or note'; end if;
 if not exists(select 1 from public.church_people where id=p_person_id and archived=false) then raise exception 'Select an active person'; end if;
 if not exists(select 1 from public.ministry_teams where id=p_team_id and active=true) then raise exception 'Select an active ministry'; end if;
 if exists(select 1 from public.ministry_participation where person_id=p_person_id and team_id=p_team_id) then raise exception 'This person already has a record in that ministry'; end if;
 insert into public.ministry_participation(person_id,team_id,team_role,status) values (p_person_id,p_team_id,trim(p_role),'interested') returning * into v_member;
 update public.ministry_handoffs set follow_up_notes=coalesce(p_note,''),updated_at=now()
 where participation_id=v_member.id returning * into v_handoff;
 if v_handoff.id is null then raise exception 'Ministry notification was not created'; end if;
 return v_handoff;
end $function$;
commit;
