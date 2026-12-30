-- Order numbers: skip any number that's already taken (needed once the count has been restarted), so confirming
-- a paid order can never fail on a duplicate number. Also lets the count start at 0.
alter sequence public.order_serial minvalue 0;

create or replace function public.assign_order_serial() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if old.status in ('pending', 'failed') and new.status not in ('pending', 'failed') and new.order_number !~ '^NOR[0-9]{6,}$' then
    loop
      n := 'NOR' || to_char(now() at time zone 'Asia/Kolkata', 'YY') || lpad(nextval('public.order_serial')::text, 4, '0');
      exit when not exists (select 1 from public.orders where order_number = n);
    end loop;
    new.order_number := n;
  end if;
  return new;
end $$;
revoke all on function public.assign_order_serial() from public, anon, authenticated;
