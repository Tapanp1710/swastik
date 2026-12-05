-- Which channel told the shop owner about the order: whatsapp | whatsapp-callmebot | email | none
alter table public.orders add column if not exists notified_via text;
create index if not exists orders_payment_order_idx on public.orders (payment_order_id);
