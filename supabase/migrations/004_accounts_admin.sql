-- Accounts (mobile OTP via Supabase Auth), admin portal, product photos
alter table public.orders add column if not exists user_id uuid references auth.users (id) on delete set null;
alter table public.orders add column if not exists phone_verified boolean not null default false;
alter table public.orders add column if not exists tracking text;      -- courier + tracking number, shown to the customer
alter table public.orders add column if not exists admin_note text;
create index if not exists orders_phone_idx on public.orders (phone);
create index if not exists orders_user_idx on public.orders (user_id);

alter table public.contact_messages add column if not exists handled boolean not null default false;

-- Quick-view text and extra photos (were only in shared/catalogue.json)
alter table public.products add column if not exists about text;
alter table public.products add column if not exists gallery jsonb not null default '[]';
update public.products p set about = v.about, gallery = v.gallery
from (values
  ('murukulu', 'A Sankranti favourite across Andhra and Telangana. The dough is pressed into spirals by hand and fried until crisp all the way through, made for tea-time and lunchbox snacking.', '["/products/murukulu-2.jpg"]'::jsonb),
  ('gaarelu', 'Savoury lentil rings that turn up at every Telugu festival and celebration. Crisp outside and soft inside; enjoy them as they are or with chutney.', '["/products/gaarelu-2.jpg"]'::jsonb),
  ('boondi', 'A spicy, crunchy mix for the snack jar. Great on its own, sprinkled over curd rice, or as a topping for chaat.', '["/products/boondi-2.jpg"]'::jsonb),
  ('sakinalu', 'A Telangana Sankranti tradition: rice-flour dough coiled by hand into rings and slow-fried for a light, brittle crunch.', '["/products/sakinalu-2.jpg"]'::jsonb),
  ('laddulu', 'The classic celebration sweet. Tiny drops of boondi rolled by hand into soft laddus, a favourite for festivals, pujas and gifting.', '["/products/laddulu-2.jpg"]'::jsonb),
  ('nuvvula-laddu', 'A winter and Sankranti favourite. Sesame and jaggery bound into crunchy laddus for a wholesome sweet bite.', '["/products/nuvvula-laddu-2.jpg"]'::jsonb),
  ('neyyi-biscuits', 'Old-style bakery biscuits, light and crumbly, with a gentle sweetness that goes well with tea or coffee.', '["/products/neyyi-biscuits-2.jpg"]'::jsonb),
  ('ariselu', 'A traditional Sankranti sweet of rice flour and jaggery, chewy at the centre with a crisp sesame crust.', '["/products/ariselu-2.jpg"]'::jsonb),
  ('garjalu', 'Also known as kajjikayalu, a festive favourite for Diwali and Ugadi: flaky crescent shells with a sweet coconut and jaggery filling.', '["/products/garjalu-2.jpg"]'::jsonb),
  ('curry-leaves-podi', 'Mix a spoonful into hot rice with ghee or sesame oil, or sprinkle it over idli and dosa.', '["/products/curry-leaves-podi-2.jpg"]'::jsonb),
  ('moringa-podi', 'Mix a spoonful into hot rice with ghee, or sprinkle it over idli and dosa for an easy, everyday dose of greens.', '["/products/moringa-podi-2.jpg"]'::jsonb)
) as v(id, about, gallery)
where p.id = v.id and p.about is null;

-- Photos uploaded from the admin portal (public read; uploads only via one-time URLs the server signs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
