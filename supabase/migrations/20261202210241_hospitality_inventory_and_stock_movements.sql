-- Applied to the connected Salt & Light Church Supabase project.
create table public.hospitality_inventory_items (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 2 and 120),
 category text not null default 'Other' check(category in ('Coffee & Drinks','Cups & Serving','Paper & Restroom','Cleaning','Kitchen & Food','Other')),
 unit text not null default 'each' check(length(trim(unit)) between 1 and 30),
 quantity integer not null default 0 check(quantity >= 0),
 minimum_quantity integer not null default 0 check(minimum_quantity >= 0),
 target_quantity integer not null default 0 check(target_quantity >= minimum_quantity),
 storage_location text not null default '' check(length(storage_location) <= 120),
 notes text not null default '' check(length(notes) <= 600),
 active boolean not null default true,
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
create unique index hospitality_inventory_active_name_key on public.hospitality_inventory_items (lower(trim(name))) where active;
create index hospitality_inventory_category_idx on public.hospitality_inventory_items(category,name);
alter table public.hospitality_inventory_items enable row level security;
revoke all on public.hospitality_inventory_items from anon;
grant select,insert,update on public.hospitality_inventory_items to authenticated;
create policy "Church admins view hospitality inventory" on public.hospitality_inventory_items for select to authenticated using ((select public.is_event_admin((select auth.uid()))));
create policy "Church admins add hospitality inventory" on public.hospitality_inventory_items for insert to authenticated with check ((select public.is_event_admin((select auth.uid()))));
create policy "Church admins edit hospitality inventory" on public.hospitality_inventory_items for update to authenticated using ((select public.is_event_admin((select auth.uid())))) with check ((select public.is_event_admin((select auth.uid()))));
create table public.hospitality_inventory_movements (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references public.hospitality_inventory_items(id) on delete restrict,
 change_amount integer not null check(change_amount <> 0 and abs(change_amount) <= 100000),
 quantity_after integer not null check(quantity_after >= 0),
 note text not null default '' check(length(note)<=250),
 actor_id uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create index hospitality_inventory_movements_recent_idx on public.hospitality_inventory_movements(item_id,created_at desc);
alter table public.hospitality_inventory_movements enable row level security;
revoke all on public.hospitality_inventory_movements from anon;
grant select,insert on public.hospitality_inventory_movements to authenticated;
create policy "Church admins view inventory changes" on public.hospitality_inventory_movements for select to authenticated using ((select public.is_event_admin((select auth.uid()))));
-- Movement inserts only through the controlled inventory adjustment function.
create function public.adjust_hospitality_inventory(p_item_id uuid,p_delta integer,p_note text default '')
returns public.hospitality_inventory_items
language plpgsql security invoker set search_path = ''
as $$
declare v_item public.hospitality_inventory_items;
begin
 if auth.uid() is null or not public.is_event_admin(auth.uid()) then raise exception 'Not authorized'; end if;
 if p_delta is null or p_delta = 0 or abs(p_delta) > 100000 or length(coalesce(p_note,''))>250 then raise exception 'Invalid stock change'; end if;
 select * into v_item from public.hospitality_inventory_items where id=p_item_id and active for update;
 if not found then raise exception 'Item not found'; end if;
 if v_item.quantity+p_delta < 0 then raise exception 'Not enough stock'; end if;
 update public.hospitality_inventory_items set quantity=quantity+p_delta,updated_at=now() where id=p_item_id returning * into v_item;
 insert into public.hospitality_inventory_movements(item_id,change_amount,quantity_after,note,actor_id)
 values(p_item_id,p_delta,v_item.quantity,coalesce(p_note,''),auth.uid());
 return v_item;
end $$;
revoke all on function public.adjust_hospitality_inventory(uuid,integer,text) from public,anon;
grant execute on function public.adjust_hospitality_inventory(uuid,integer,text) to authenticated;

