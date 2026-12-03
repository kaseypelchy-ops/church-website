-- Applied to connected Salt & Light Church database.
create function public.submit_ministry_handoff(p_person_id uuid,p_team_id uuid,p_role text default 'volunteer',p_note text default '')
returns public.ministry_handoffs language plpgsql security invoker set search_path='' as $$
declare v_member public.ministry_participation; v_handoff public.ministry_handoffs;
begin
 if auth.uid() is null or not public.is_event_admin(auth.uid()) then raise exception 'Church staff access required'; end if;
 if length(trim(coalesce(p_role,'')))<2 or length(trim(p_role))>60 or length(coalesce(p_note,''))>1200 then raise exception 'Invalid volunteer role or note'; end if;
 if not exists(select 1 from public.church_people where id=p_person_id and archived=false) then raise exception 'Select an active person'; end if;
 if not exists(select 1 from public.ministry_teams where id=p_team_id and active=true) then raise exception 'Select an active ministry'; end if;
 if exists(select 1 from public.ministry_participation where person_id=p_person_id and team_id=p_team_id) then raise exception 'This person already has a record in that ministry'; end if;
 insert into public.ministry_participation(person_id,team_id,team_role,status) values (p_person_id,p_team_id,trim(p_role),'interested') returning * into v_member;
 update public.ministry_handoffs set follow_up_notes=coalesce(p_note,''),updated_at=now()
 where participation_id=v_member.id returning * into v_handoff;
 if v_handoff.id is null then raise exception 'Ministry notification was not created'; end if;
 return v_handoff;
end $$;
revoke all on function public.submit_ministry_handoff(uuid,uuid,text,text) from public,anon;
grant execute on function public.submit_ministry_handoff(uuid,uuid,text,text) to authenticated;
