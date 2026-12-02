-- Staff-only, atomic, repeatable CSV import. Uses invoker permissions and existing RLS.
-- Only summary metadata is returned; no congregation PII is persisted in import logs.
create or replace function public.church_import_congregation(p_rows jsonb,p_dry_run boolean default true)
returns jsonb language plpgsql security invoker set search_path = '' as $body$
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
 if (select auth.uid()) is null or not (select public.is_event_admin((select auth.uid()))) then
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
end $body$;
revoke all on function public.church_import_congregation(jsonb,boolean) from public,anon;
grant execute on function public.church_import_congregation(jsonb,boolean) to authenticated;
