-- Order numbers are now NOR1, NOR2, NOR3, … (older ones like NOR260015 stay as they are).
-- Still given only when an order is confirmed, and still skips any number that's already taken.
create or replace function public.assign_order_serial() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if old.status in ('pending', 'failed') and new.status not in ('pending', 'failed') and new.order_number !~ '^NOR[0-9]+$' then
    loop
      n := 'NOR' || nextval('public.order_serial')::text;
      exit when not exists (select 1 from public.orders where order_number = n);
    end loop;
    new.order_number := n;
  end if;
  return new;
end $$;
revoke all on function public.assign_order_serial() from public, anon, authenticated;

alter sequence public.order_serial restart with 1;
