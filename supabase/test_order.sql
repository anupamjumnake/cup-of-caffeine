-- Creates one fake cash order for table 3, for testing only
with o as (
  insert into orders (table_number, payment_method, subtotal, total)
  values (3, 'cash', 80, 80) returning id
), i as (
  insert into order_items (order_id, item_name, unit_price, quantity)
  select id, 'Cold Coffee', 80, 1 from o
)
insert into order_contacts (order_id, name, phone)
select id, 'Test Customer', '9000000000' from o;
