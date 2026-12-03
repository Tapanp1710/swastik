-- Vegan option: products with vegan_option = true can be ordered in a vegan version
-- (no ghee or dairy, same price). The choice is saved per order item as "vegan": true|false.
alter table public.products add column if not exists vegan_option boolean not null default false;
update public.products set vegan_option = true where category = 'sweet';
