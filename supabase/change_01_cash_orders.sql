-- Cash ordering and order status. Run once in the SQL Editor.
create or replace function place_cash_order(
  p_table int, p_code text, p_name text, p_phone text, p_items jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.settings;
  v_count int;
  v_valid int;
  v_subtotal numeric(10,2);
  v_gst numeric(10,2) := 0;
  v_id uuid;
begin
  select * into cfg from public.settings where id = 1;
  if not cfg.cash_enabled then
    raise exception 'Cash orders are switched off right now';
  end if;
  if not exists (select 1 from public.cafe_tables where table_number = p_table and code = p_code) then
    raise exception 'Please scan the QR code on your table again';
  end if;

  -- one order at a time per table, so the limit below cannot be skipped
  perform pg_advisory_xact_lock(p_table);
  if (select count(*) from public.orders
      where table_number = p_table and status = 'placed'
        and payment_status = 'pending') >= 3 then
    raise exception 'This table has unpaid orders. Please pay at the counter first';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Your cart is empty or too large';
  end if;

  select count(*), count(m.id), sum(m.price * x.qty)
    into v_count, v_valid, v_subtotal
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  left join public.menu_items m
    on m.id = x.id and not m.is_sold_out and x.qty between 1 and 20;

  if v_count <> v_valid then
    raise exception 'Something in your cart is no longer available. Please refresh';
  end if;

  if cfg.gst_enabled then
    v_gst := round(v_subtotal * cfg.gst_rate / 100, 2);
  end if;

  insert into public.orders (table_number, payment_method, subtotal, gst_amount, total)
  values (p_table, 'cash', v_subtotal, v_gst, v_subtotal + v_gst)
  returning id into v_id;

  insert into public.order_items (order_id, item_id, item_name, unit_price, unit_cost, quantity)
  select v_id, m.id, m.category || ': ' || m.name, m.price, c.cost_price, x.qty
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  join public.menu_items m on m.id = x.id
  left join public.item_costs c on c.item_id = m.id;

  insert into public.order_contacts (order_id, name, phone)
  values (v_id, trim(p_name), p_phone);

  return v_id;
end $$;

create or replace function get_order_status(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', o.status,
    'table_number', o.table_number,
    'total', o.total,
    'items', (select jsonb_agg(jsonb_build_object('name', i.item_name, 'quantity', i.quantity) order by i.id)
              from public.order_items i where i.order_id = o.id))
  from public.orders o where o.id = p_id;
$$;

revoke all on function place_cash_order(int, text, text, text, jsonb) from public;
revoke all on function get_order_status(uuid) from public;
grant execute on function place_cash_order(int, text, text, text, jsonb) to anon, authenticated;
grant execute on function get_order_status(uuid) to anon, authenticated;
