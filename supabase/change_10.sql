-- Offers and combos. Run after change_09. Safe to run again.
create table if not exists offers (
  id bigint generated always as identity primary key,
  title text not null,
  price numeric(10,2) not null check (price >= 0),
  cost numeric(10,2) check (cost >= 0),
  items jsonb not null,
  image_path text,
  active boolean not null default true
);
alter table offers enable row level security;
revoke all on offers from anon, authenticated;
grant select (id, title, price, items, image_path, active) on offers to anon; -- never cost
grant select, insert, update, delete on offers to authenticated;
grant all on offers to service_role;
drop policy if exists "public reads" on offers;
create policy "public reads" on offers for select to anon using (active);
drop policy if exists "admin all" on offers;
create policy "admin all" on offers for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function place_order(p_table int, p_code text, p_items jsonb, p_name text, p_phone text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid := gen_random_uuid();
  wanted int; n1 int; n2 int; s1 numeric; s2 numeric; sub numeric(10,2); gst numeric(10,2);
begin
  if not exists (select 1 from public.cafe_tables where table_number = p_table and code = p_code) then
    raise exception 'Please scan the QR code on your table again'; end if;
  if not exists (select 1 from public.settings where cash_enabled) then raise exception 'Please order at the counter'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'Enter your name'; end if;
  if coalesce(p_phone, '') !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if (select count(*) from public.orders where table_number = p_table and status = 'placed') >= 3 then
    raise exception 'This table has orders waiting. Please speak to the counter'; end if;
  select count(*) into wanted from jsonb_to_recordset(p_items) as x(qty int);
  if wanted not between 1 and 30 then raise exception 'Check your cart'; end if;

  select count(*), coalesce(sum(m.price * x.qty), 0) into n1, s1
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  join public.menu_items m on m.id = x.id and not m.is_sold_out
  where x.qty between 1 and 20;

  select count(*), coalesce(sum(o.price * x.qty), 0) into n2, s2
  from jsonb_to_recordset(p_items) as x(offer bigint, qty int)
  join public.offers o on o.id = x.offer and o.active
  where x.qty between 1 and 20 and not exists (
    select 1 from jsonb_to_recordset(o.items) as p(id bigint)
    left join public.menu_items m on m.id = p.id
    where m.id is null or m.is_sold_out or m.category in (select category from public.coming_soon));

  if n1 + n2 <> wanted then raise exception 'An item or offer is no longer available. Refresh the menu'; end if;
  sub := s1 + s2;
  select case when gst_enabled then round(sub * gst_rate / 100, 2) else 0 end into gst from public.settings;

  insert into public.orders (id, table_number, payment_method, subtotal, gst_amount, total)
  values (new_id, p_table, 'cash', sub, gst, sub + gst);

  insert into public.order_items (order_id, item_id, item_name, unit_price, unit_cost, quantity)
  select new_id, m.id, m.name, m.price, c.cost_price, x.qty
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  join public.menu_items m on m.id = x.id
  left join public.item_costs c on c.item_id = m.id;

  insert into public.order_items (order_id, item_name, unit_price, unit_cost, quantity)
  select new_id, o.title || ' (' || (
      select string_agg(p.qty || ' × ' || m.name, ', ')
      from jsonb_to_recordset(o.items) as p(id bigint, qty int)
      join public.menu_items m on m.id = p.id) || ')',
    o.price, o.cost, x.qty
  from jsonb_to_recordset(p_items) as x(offer bigint, qty int)
  join public.offers o on o.id = x.offer;

  insert into public.order_contacts (order_id, name, phone) values (new_id, trim(p_name), p_phone);
  return new_id;
end $$;
notify pgrst, 'reload schema';
