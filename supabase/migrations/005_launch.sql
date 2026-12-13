-- Launch on norurey.in: sign-in required to order, "placed" orders while the payment gateway is pending,
-- owner settings editable from the admin portal, WebP-only photo storage, and housekeeping to stay in the free plan.

-- "placed" = order received, payment collected by the shop (used while Razorpay isn't connected)
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending', 'placed', 'paid', 'failed', 'cancelled', 'shipped', 'delivered'));
create index if not exists orders_user_created_idx on public.orders (user_id, created_at desc);

-- Shop settings (WhatsApp alert setup, public contact details). Server-only: RLS on, no policies.
create table if not exists public.settings (
  key         text primary key,
  value       text not null default '',
  updated_at  timestamptz not null default now()
);
alter table public.settings enable row level security;
-- belt and braces: the browser roles can't touch server-only tables even if a policy is added by mistake
revoke all on public.settings, public.orders, public.contact_messages from anon, authenticated;

-- Product photos: WebP only, 1 MB max (the admin portal converts and shrinks photos before upload)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 1048576, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/webp'];

-- Photos now live in Supabase Storage as WebP (uploaded by scripts/upload-images.mjs)
update public.products set
  image_url = 'https://atqqkmsbrfaldczkpsyb.supabase.co/storage/v1/object/public/product-images/products/' || id || '.webp',
  gallery = jsonb_build_array('https://atqqkmsbrfaldczkpsyb.supabase.co/storage/v1/object/public/product-images/products/' || id || '-2.webp')
where image_url like '/products/%';

-- Housekeeping: drop checkouts that were never paid after 14 days (keeps the 500 MB database tidy)
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'purge-abandoned-orders';
select cron.schedule('purge-abandoned-orders', '30 21 * * *',
  $$delete from public.orders where status in ('pending', 'failed') and created_at < now() - interval '14 days'$$);
