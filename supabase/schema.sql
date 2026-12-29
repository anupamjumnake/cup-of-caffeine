-- Cup of Caffeine: dine-in QR ordering
-- Run once in a new Supabase project (SQL Editor).

create table admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table settings (
  id int primary key default 1 check (id = 1),   -- only one row
  gst_enabled boolean not null default false,
  gst_rate numeric(5,2) not null default 5 check (gst_rate between 0 and 100),
  cash_enabled boolean not null default true
);
insert into settings default values;

create table cafe_tables (
  table_number int primary key check (table_number > 0),
  code text not null unique default replace(gen_random_uuid()::text, '-', '')  -- goes in the QR link
);

create table menu_items (
  id bigint generated always as identity primary key,
  category text not null,
  name text not null,
  price numeric(10,2) not null check (price >= 0),
  is_sold_out boolean not null default false,
  sort_order int not null default 0
);

-- Kept separate so customers can never read cost prices
create table item_costs (
  item_id bigint primary key references menu_items(id) on delete cascade,
  cost_price numeric(10,2) not null check (cost_price >= 0)
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  table_number int not null,
  status text not null default 'placed'
    check (status in ('placed','accepted','preparing','completed','rejected','refunded')),
  payment_method text not null check (payment_method in ('online','cash')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending','paid','refunded')),
  subtotal numeric(10,2) not null check (subtotal >= 0),
  gst_amount numeric(10,2) not null default 0,
  total numeric(10,2) not null check (total >= 0),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Name and name/price snapshots keep history correct after menu changes
create table order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders(id) on delete cascade,
  item_id bigint references menu_items(id) on delete set null,
  item_name text not null,
  unit_price numeric(10,2) not null,
  unit_cost numeric(10,2),
  quantity int not null check (quantity between 1 and 20)
);

-- Temporary customer details
create table order_contacts (
  order_id uuid primary key references orders(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$')
);

-- Delete name and phone once an order is finished
create function clear_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('completed','refunded')
     or (new.status = 'rejected' and new.payment_status <> 'paid') then
    delete from public.order_contacts where order_id = new.id;
  end if;
  if new.status = 'completed' and old.status <> 'completed' then
    new.completed_at := now();
  end if;
  return new;
end $$;

create trigger orders_clear_contact
before update on orders
for each row execute function clear_contact();

-- Security ---------------------------------------------------------
create function is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

alter table admins         enable row level security;
alter table settings       enable row level security;
alter table cafe_tables    enable row level security;
alter table menu_items     enable row level security;
alter table item_costs     enable row level security;
alter table orders         enable row level security;
alter table order_items    enable row level security;
alter table order_contacts enable row level security;

revoke all on admins, settings, cafe_tables, menu_items, item_costs,
  orders, order_items, order_contacts from anon, authenticated;

-- Customers: read the menu and settings only.
-- Orders are created and tracked through server functions.
grant select on menu_items, settings to anon;
grant select, insert, update, delete on settings, cafe_tables, menu_items,
  item_costs, orders, order_items, order_contacts to authenticated;
grant all on admins, settings, cafe_tables, menu_items, item_costs,
  orders, order_items, order_contacts to service_role;

create policy "public reads menu" on menu_items for select to anon using (true);
create policy "public reads settings" on settings for select to anon using (true);

create policy "admin all" on settings       for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin all" on cafe_tables    for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin all" on menu_items     for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin all" on item_costs     for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin all" on orders         for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin all" on order_items    for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin all" on order_contacts for all to authenticated using (is_admin()) with check (is_admin());

-- Live new-order alerts on the admin screen
alter publication supabase_realtime add table orders;

-- After creating the owner's login (Authentication > Users), run:
-- insert into admins (user_id) values ('PASTE-OWNER-USER-ID');
