-- Customer accounts (Google login). One row per account, written at the first login only, numbered 1, 2, 3, …
create table if not exists public.customers (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  customer_no integer not null unique,
  name        text not null default '',
  email       text not null default '',
  phone       text,                                  -- typed by the customer, not verified
  created_at  timestamptz not null default now()
);
create sequence if not exists public.customer_serial;

-- server only: customers read and change their own row through our API, never directly
alter table public.customers enable row level security;
revoke all on public.customers from anon, authenticated;
grant select, insert, update, delete on public.customers to service_role;

-- Returns the customer's row, creating it on the first login. The lock makes two logins at the same moment wait for
-- each other, so nobody gets two rows, and repeat logins don't use up a number.
create or replace function public.register_customer(p_user uuid, p_name text, p_email text)
returns setof public.customers
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from customers where user_id = p_user) then
    perform pg_advisory_xact_lock(hashtext('register_customer'));
    if not exists (select 1 from customers where user_id = p_user) then
      insert into customers (user_id, customer_no, name, email)
      values (p_user, nextval('customer_serial'), coalesce(p_name, ''), coalesce(p_email, ''));
    end if;
  end if;
  return query select * from customers where user_id = p_user;
end $$;
revoke all on function public.register_customer(uuid, text, text) from public, anon, authenticated;
grant execute on function public.register_customer(uuid, text, text) to service_role;
