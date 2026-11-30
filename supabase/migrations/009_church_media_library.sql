begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('church-media','church-media',true,4194304,array['image/jpeg','image/png','image/webp'])
 on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Church media admins list') then
  create policy "Church media admins list" on storage.objects for select to authenticated using(bucket_id='church-media' and (select public.is_event_admin(auth.uid())));
 end if;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Church media admins upload') then
  create policy "Church media admins upload" on storage.objects for insert to authenticated with check(bucket_id='church-media' and (select public.is_event_admin(auth.uid())));
 end if;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Church media admins remove') then
  create policy "Church media admins remove" on storage.objects for delete to authenticated using(bucket_id='church-media' and (select public.is_event_admin(auth.uid())));
 end if;
end $$;
alter table public.church_announcements add column if not exists image_url text not null default '' check(length(image_url)<=500);
grant select(image_url) on public.church_announcements to anon;
commit;