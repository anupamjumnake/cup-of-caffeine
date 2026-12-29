-- Pay after order: record UPI at counter, and keep the name until payment is received
alter table orders drop constraint orders_payment_method_check;
alter table orders add constraint orders_payment_method_check
  check (payment_method in ('online','cash','upi'));

create or replace function clear_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.status = 'completed' and new.payment_status = 'paid')
     or new.status = 'refunded'
     or (new.status = 'rejected' and new.payment_status <> 'paid') then
    delete from public.order_contacts where order_id = new.id;
  end if;
  if new.status = 'completed' and old.status <> 'completed' then
    new.completed_at := now();
  end if;
  return new;
end $$;
