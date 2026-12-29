-- Saved customer details; the mobile number is the unique ID. Safe to run again.
create table if not exists customers (
  phone text primary key,
  name text not null,
  first_visit timestamptz not null default now(),
  last_visit timestamptz not null default now(),
  orders_count int not null default 1,
  last_order uuid
);
alter table customers enable row level security;
revoke all on customers from anon, authenticated;
grant select, delete on customers to authenticated;
grant all on customers to service_role;

drop policy if exists "admin reads" on customers;
create policy "admin reads" on customers for select to authenticated using (public.is_admin());
drop policy if exists "admin deletes" on customers;
create policy "admin deletes" on customers for delete to authenticated using (public.is_admin());

-- Save automatically whenever an order comes with a mobile number
create or replace function remember_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.phone is not null then
    insert into public.customers as c (phone, name, last_order)
    values (new.phone, new.name, new.order_id)
    on conflict (phone) do update
      set name = case when excluded.name = 'Walk-in' then c.name else excluded.name end,
          last_visit = now(), orders_count = c.orders_count + 1, last_order = excluded.last_order;
  end if;
  return new;
end $$;

drop trigger if exists order_contacts_remember on order_contacts;
create trigger order_contacts_remember after insert on order_contacts
for each row execute function remember_customer();

notify pgrst, 'reload schema';
