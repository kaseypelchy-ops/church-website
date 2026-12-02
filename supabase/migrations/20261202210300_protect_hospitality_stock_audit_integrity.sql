-- Applied to the connected Salt & Light Church Supabase project.
alter function public.adjust_hospitality_inventory(uuid,integer,text) security definer;
revoke update on public.hospitality_inventory_items from authenticated;
grant update(name,category,unit,minimum_quantity,target_quantity,storage_location,notes,active,updated_at) on public.hospitality_inventory_items to authenticated;
drop policy if exists "Church admins add hospitality inventory" on public.hospitality_inventory_items;
create policy "Church admins add hospitality inventory" on public.hospitality_inventory_items
for insert to authenticated with check (quantity = 0 and (select public.is_event_admin((select auth.uid()))));

