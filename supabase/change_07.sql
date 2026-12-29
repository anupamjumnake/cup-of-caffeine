-- Optional name and mobile for counter orders. Safe to run again.
drop function if exists counter_order(jsonb, text, text, uuid);

create or replace function counter_order(p_items jsonb, p_name text, p_payment text, p_bill uuid default null, p_phone text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  new_id uuid := gen_random_uuid();
  sub numeric(10,2);
  gst numeric(10,2);
  v_table int;
  v_bill uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if p_payment not in ('cash','upi','later') then raise exception 'Unknown payment type'; end if;

  if p_bill is not null then
    select table_number, coalesce(bill_id, id) into v_table, v_bill
    from public.orders where id = p_bill;
    if not found then raise exception 'Bill not found'; end if;
  end if;

  select sum(m.price * x.qty) into sub
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  join public.menu_items m on m.id = x.id and not m.is_sold_out;
  if sub is null then raise exception 'No available items in the order'; end if;

  select case when gst_enabled then round(sub * gst_rate / 100, 2) else 0 end
    into gst from public.settings;

  insert into public.orders (id, table_number, bill_id, status, payment_method, payment_status, subtotal, gst_amount, total)
  values (new_id, v_table, v_bill, 'accepted',
          case when p_payment = 'upi' then 'upi' else 'cash' end,
          case when p_payment = 'later' then 'pending' else 'paid' end,
          sub, gst, sub + gst);

  insert into public.order_items (order_id, item_id, item_name, unit_price, unit_cost, quantity)
  select new_id, m.id, m.name, m.price, c.cost_price, x.qty
  from jsonb_to_recordset(p_items) as x(id bigint, qty int)
  join public.menu_items m on m.id = x.id and not m.is_sold_out
  left join public.item_costs c on c.item_id = m.id;

  if coalesce(p_phone, '') <> '' and p_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid mobile number or leave it empty';
  end if;
  if trim(coalesce(p_name, '')) <> '' or coalesce(p_phone, '') <> '' then
    insert into public.order_contacts (order_id, name, phone)
    values (new_id, left(coalesce(nullif(trim(p_name), ''), 'Walk-in'), 60), nullif(p_phone, ''));
  end if;
  return new_id;
end $$;

grant execute on function counter_order(jsonb, text, text, uuid, text) to authenticated;
