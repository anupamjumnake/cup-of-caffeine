-- "Before" price and "Only" label for offers. Run after change_10. Safe to run again.
alter table offers add column if not exists old_price numeric(10,2) check (old_price >= 0);
alter table offers add column if not exists show_only boolean not null default false;
grant select (old_price, show_only) on offers to anon;
notify pgrst, 'reload schema';
