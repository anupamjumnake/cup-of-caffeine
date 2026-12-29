-- Coming Soon categories. Safe to run again.
create table if not exists coming_soon (category text primary key);
alter table coming_soon enable row level security;
grant select on coming_soon to anon;
grant select, insert, delete on coming_soon to authenticated;
grant all on coming_soon to service_role;

drop policy if exists "public reads" on coming_soon;
create policy "public reads" on coming_soon for select to anon using (true);
drop policy if exists "admin all" on coming_soon;
create policy "admin all" on coming_soon for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Refuse orders for these items, from customers or the counter
create or replace function block_coming_soon() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.menu_items m join public.coming_soon c using (category)
             where m.id = new.item_id) then
    raise exception 'An item is coming soon and cannot be ordered yet. Refresh the menu';
  end if;
  return new;
end $$;

drop trigger if exists order_items_coming_soon on order_items;
create trigger order_items_coming_soon before insert on order_items
for each row execute function block_coming_soon();

notify pgrst, 'reload schema';
