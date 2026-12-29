-- Photos for categories and items. Safe to run again.
alter table menu_items add column if not exists image_path text;

create table if not exists category_images (
  category text primary key,
  image_path text not null
);
alter table category_images enable row level security;
grant select on category_images to anon;
grant select, insert, update, delete on category_images to authenticated;
grant all on category_images to service_role;

drop policy if exists "public reads" on category_images;
create policy "public reads" on category_images for select to anon using (true);
drop policy if exists "admin all" on category_images;
create policy "admin all" on category_images for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Photo storage: anyone can view, only the owner can change
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-photos', 'menu-photos', true, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "admin manages menu photos" on storage.objects;
create policy "admin manages menu photos" on storage.objects for all to authenticated
  using (bucket_id = 'menu-photos' and public.is_admin())
  with check (bucket_id = 'menu-photos' and public.is_admin());

notify pgrst, 'reload schema';
