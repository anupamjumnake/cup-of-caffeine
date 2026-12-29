-- Link each order to its customer. Run after change_08. Safe to run again.
alter table orders add column if not exists customer_phone text
  references customers(phone) on delete set null;
create index if not exists orders_customer_phone_idx on orders (customer_phone, created_at);

create or replace function remember_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.phone is not null then
    insert into public.customers as c (phone, name, last_order)
    values (new.phone, new.name, new.order_id)
    on conflict (phone) do update
      set name = case when excluded.name = 'Walk-in' then c.name else excluded.name end,
          last_visit = now(), orders_count = c.orders_count + 1, last_order = excluded.last_order;
    update public.orders set customer_phone = new.phone where id = new.order_id;
  end if;
  return new;
end $$;

notify pgrst, 'reload schema';
