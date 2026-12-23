begin;
-- Preserve existing primary role and append additional grants. The primary is
-- for display and compatibility; all permission checks evaluate the entire array.
alter table public.church_office_access add column additional_roles text[] not null default '{}';
alter table public.church_office_access add constraint valid_additional_roles check (
 cardinality(additional_roles)<=7 and
 additional_roles <@ array['system_admin','pastor','caregiver','office_staff','ministry_lead','hospitality','worship','finance']::text[]
 and array_position(additional_roles,null) is null and not (role=any(additional_roles))
);
alter table public.church_office_access_log add column previous_additional_roles text[];
alter table public.church_office_access_log add column new_additional_roles text[] not null default '{}';

create or replace function office_private.has_permission(permission text) returns boolean language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from public.church_office_access a
  cross join lateral unnest(array_prepend(a.role,a.additional_roles)) r(role)
  where a.user_id=auth.uid() and a.active and (
    permission='office'
    or (permission='admin' and r.role='system_admin')
    or (permission='finance' and r.role='finance')
    or (permission='pastoral' and (r.role in ('pastor','caregiver') or (r.role='system_admin' and a.pastoral_test_access)))
    or (permission in ('people_read','people_write','events','registration_read','inquiries','communications','sunday','sermons','media','ministries','volunteers','clearances','hospitality','tasks') and (
      r.role='system_admin'
      or (r.role='office_staff' and permission<>'sermons')
      or (r.role='pastor' and permission in ('people_read','sunday','sermons','media'))
      or (r.role='ministry_lead' and permission in ('people_read','registration_read','ministries','volunteers'))
      or (r.role='hospitality' and permission='hospitality')
      or (r.role='worship' and permission in ('sunday','media'))
    ))
  )
 )
$$;

create or replace function pastoral_private.care_role() returns text language sql stable security definer set search_path='' as $$
 select p.role from public.pastoral_care_users p join public.church_office_access a on a.user_id=p.user_id
 where p.user_id=auth.uid() and a.active and (
  p.role=any(array_prepend(a.role,a.additional_roles))
  or ('system_admin'=any(array_prepend(a.role,a.additional_roles)) and a.pastoral_test_access)
 )
$$;

create or replace function office_private.log_access_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.church_office_access_log(actor_id,target_id,new_role,new_additional_roles,new_active,new_pastoral_test_access)
  values(auth.uid(),new.user_id,new.role,new.additional_roles,new.active,new.pastoral_test_access);
 elsif old.role is distinct from new.role or old.additional_roles is distinct from new.additional_roles or old.active is distinct from new.active or old.pastoral_test_access is distinct from new.pastoral_test_access then
  insert into public.church_office_access_log(actor_id,target_id,previous_role,new_role,previous_additional_roles,new_additional_roles,previous_active,new_active,previous_pastoral_test_access,new_pastoral_test_access)
  values(auth.uid(),new.user_id,old.role,new.role,old.additional_roles,new.additional_roles,old.active,new.active,old.pastoral_test_access,new.pastoral_test_access);
 end if;
 return new;
end $$;

create function office_private.list_staff_v2() returns table(user_id uuid,email text,display_name text,role text,additional_roles text[],active boolean,pastoral_test_access boolean) language plpgsql security definer set search_path='' as $$
begin
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 return query select a.user_id,u.email::text,a.display_name,a.role,a.additional_roles,a.active,a.pastoral_test_access from public.church_office_access a join auth.users u on u.id=a.user_id order by a.display_name;
end $$;

create function office_private.assign_staff_v2(account_email text, staff_name text, staff_roles text[], staff_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare target uuid; primary_role text; extras text[]; care text;
begin
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 if staff_roles is null or cardinality(staff_roles) not between 1 and 8 or array_ndims(staff_roles)<>1 or array_lower(staff_roles,1)<>1
  or array_position(staff_roles,null) is not null
  or not staff_roles <@ array['system_admin','pastor','caregiver','office_staff','ministry_lead','hospitality','worship','finance']::text[]
  or cardinality(staff_roles)<>(select count(distinct r) from unnest(staff_roles) as r)
  or staff_active is null or length(trim(coalesce(staff_name,''))) not between 1 and 120 then raise exception 'Invalid role or name'; end if;
 select id into target from auth.users where lower(email)=lower(trim(account_email)) and email_confirmed_at is not null;
 if target is null then raise exception 'No verified account found'; end if;
 if target=auth.uid() then raise exception 'You cannot change your own role or deactivate your own account'; end if;
 lock table public.church_office_access in share row exclusive mode;
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 primary_role:=staff_roles[1]; extras:=coalesce(staff_roles[2:8],'{}');
 insert into public.church_office_access(user_id,display_name,role,additional_roles,active) values(target,trim(staff_name),primary_role,extras,staff_active)
 on conflict(user_id) do update set display_name=excluded.display_name,role=excluded.role,additional_roles=excluded.additional_roles,active=excluded.active,pastoral_test_access=false,updated_at=now();
 -- Pastor takes precedence when both pastoral roles are assigned. A previously
 -- assigned care FK can remain in the roster even when all pastoral grants are removed.
 care:=case when 'pastor'=any(staff_roles) then 'pastor' when 'caregiver'=any(staff_roles) then 'caregiver' else null end;
 if care is not null then
  insert into public.pastoral_care_users(user_id,display_name,role) values(target,trim(staff_name),care)
  on conflict(user_id) do update set display_name=excluded.display_name,role=excluded.role;
 end if;
end $$;

-- Older clients remain operational but cannot overwrite a multi-role account
-- without using the new UI.
create or replace function office_private.assign_staff(account_email text,staff_name text,staff_role text,staff_active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 lock table public.church_office_access in share row exclusive mode;
 if not office_private.has_permission('admin') then raise exception 'Access denied' using errcode='42501'; end if;
 if exists(select 1 from public.church_office_access a join auth.users u on u.id=a.user_id where lower(u.email)=lower(trim(account_email)) and cardinality(a.additional_roles)>0) then raise exception 'Use the updated Staff Access page to edit multiple roles'; end if;
 perform office_private.assign_staff_v2(account_email,staff_name,array[staff_role],staff_active);
end $$;

revoke all on function office_private.list_staff_v2(),office_private.assign_staff_v2(text,text,text[],boolean) from public,anon,authenticated;
grant execute on function office_private.list_staff_v2(),office_private.assign_staff_v2(text,text,text[],boolean) to authenticated;
create function public.church_office_list_staff_v2() returns table(user_id uuid,email text,display_name text,role text,additional_roles text[],active boolean,pastoral_test_access boolean) language sql security invoker set search_path='' as $$select * from office_private.list_staff_v2()$$;
create function public.church_office_assign_staff_v2(account_email text,staff_name text,staff_roles text[],staff_active boolean) returns void language sql security invoker set search_path='' as $$select office_private.assign_staff_v2(account_email,staff_name,staff_roles,staff_active)$$;
revoke all on function public.church_office_list_staff_v2(),public.church_office_assign_staff_v2(text,text,text[],boolean) from public,anon,authenticated;
grant execute on function public.church_office_list_staff_v2(),public.church_office_assign_staff_v2(text,text,text[],boolean) to authenticated;
commit;
