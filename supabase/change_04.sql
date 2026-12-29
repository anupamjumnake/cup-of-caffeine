-- Customer ordering (pay at counter). Safe to run again.
create or replace function place_order(p_table int, p_code text, p_items jsonb, p_name text, p_phone text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid := gen_random_uuid();
  wanted int;
  found_count int;
  sub numeric(10,2);
  gst numeric(10,2);
begin
  if not exists (select 1 from public.cafe_tables where table_number = p_table and code = p_code) then
    raise exception 'Please scan the QR code on your table again';
  end if;
  if not exists (select 1 from public.settings where cash_enabled) then
    raise exception 'Please order at the counter';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'Enter your name';
  end if;
  if coalesce(p_phone, '') !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit mobile number';
  end if;
  if (select count(*) from public.orders where table_number = p_table and status = 'placed') >= 3 then
    raise exception 'This table has orders waiting. Please speak to the counter';
  end if;

  select count(*) into wanted from jsonb_to_recordset(p_items) as x(id bigint, qty int);
  if wanted not between 1 and 30 then raise exception 'Check your cart'; end if;

  select count(*), sum(m.price * x.qty) into found_count, sub
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  join public.menu_items m on m.id = x.id and not m.is_sold_out
  where x.qty between 1 and 20;
  if found_count <> wanted then
    raise exception 'An item is no longer available. Refresh the menu';
  end if;

  select case when gst_enabled then round(sub * gst_rate / 100, 2) else 0 end
    into gst from public.settings;

  insert into public.orders (id, table_number, payment_method, subtotal, gst_amount, total)
  values (new_id, p_table, 'cash', sub, gst, sub + gst);

  insert into public.order_items (order_id, item_id, item_name, unit_price, unit_cost, quantity)
  select new_id, m.id, m.name, m.price, c.cost_price, x.qty
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  join public.menu_items m on m.id = x.id
  left join public.item_costs c on c.item_id = m.id;

  insert into public.order_contacts (order_id, name, phone) values (new_id, trim(p_name), p_phone);
  return new_id;
end $$;

-- A customer can check only orders whose long random ID their phone holds
create or replace function order_status(p_ids uuid[])
returns table (id uuid, status text, payment_status text, total numeric)
language sql stable security definer set search_path = '' as $$
  select o.id, o.status, o.payment_status, o.total from public.orders o
  where o.id = any(p_ids[1:20]) and o.created_at > now() - interval '12 hours'
  order by o.created_at;
$$;

grant execute on function place_order(int, text, jsonb, text, text), order_status(uuid[]) to anon, authenticated;
notify pgrst, 'reload schema';
