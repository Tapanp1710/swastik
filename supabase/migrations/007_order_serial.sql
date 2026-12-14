-- Serial order numbers: NOR + year (YY) + 4-digit serial, e.g. NOR260001, NOR260002, …
-- A number is given when an order is confirmed (paid, or placed for cash on delivery), so checkouts that are
-- never paid don't use one up. Until then an order has a temporary checkout reference (CHK-…).
create sequence if not exists public.order_serial;

create or replace function public.assign_order_serial() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status in ('pending', 'failed') and new.status not in ('pending', 'failed') and new.order_number !~ '^NOR[0-9]{6,}$' then
    new.order_number := 'NOR' || to_char(now() at time zone 'Asia/Kolkata', 'YY') || lpad(nextval('public.order_serial')::text, 4, '0');
  end if;
  return new;
end $$;
revoke all on function public.assign_order_serial() from public, anon, authenticated;

drop trigger if exists orders_serial on public.orders;
create trigger orders_serial before update of status on public.orders
  for each row execute function public.assign_order_serial();

-- Renumber the orders that already exist (oldest first) and continue the serial after them
with c as (
  select id, row_number() over (order by coalesce(paid_at, created_at), created_at) as n
  from public.orders where status not in ('pending', 'failed')
)
update public.orders o
set order_number = 'NOR' || to_char(o.created_at at time zone 'Asia/Kolkata', 'YY') || lpad(c.n::text, 4, '0')
from c where o.id = c.id;

select setval('public.order_serial',
  greatest((select count(*) from public.orders where status not in ('pending', 'failed')), 1),
  (select count(*) from public.orders where status not in ('pending', 'failed')) > 0);
