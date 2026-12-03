-- =========================================================
-- SWASTIK Home Food — Supabase schema
-- Run in Supabase Dashboard → SQL Editor (or `supabase db push`).
-- Amounts are stored in whole rupees (INR).
-- =========================================================

-- ---------- Products (publicly readable) ----------
create table if not exists public.products (
  id            text primary key,
  name          text not null,
  name_te       text,
  category      text not null check (category in ('spicy', 'sweet', 'podi')),
  description   text,
  art           text,                 -- illustration key used when image_url is empty
  badge         text,
  image_url     text,
  variants      jsonb not null,       -- [{ "w": "250g", "p": 180 }, ...]
  sort_order    int  not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.products enable row level security;

drop policy if exists "Active products are viewable by everyone" on public.products;
create policy "Active products are viewable by everyone"
  on public.products for select
  using (is_active);

-- ---------- Orders (server-only: written with the service role key) ----------
create table if not exists public.orders (
  id                uuid primary key default gen_random_uuid(),
  order_number      text unique not null,
  customer_name     text not null,
  phone             text not null,
  email             text,
  address           text not null,
  city              text,
  pincode           text not null,
  notes             text,
  items             jsonb not null,   -- [{ id, name, w, vegan, qty, unit, total }]
  subtotal          int not null,
  shipping          int not null,
  total             int not null,
  currency          text not null default 'INR',
  status            text not null default 'pending'
                    check (status in ('pending', 'paid', 'failed', 'cancelled', 'shipped', 'delivered')),
  payment_provider  text,             -- 'razorpay' | 'demo'
  payment_order_id  text,
  payment_id        text,
  created_at        timestamptz not null default now(),
  paid_at           timestamptz
);

create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_idx on public.orders (created_at desc);

-- RLS on, no policies → only the service role (Node server) can read/write.
alter table public.orders enable row level security;

-- ---------- Contact form messages (server-only) ----------
create table if not exists public.contact_messages (
  id          bigint generated always as identity primary key,
  name        text not null,
  phone       text,
  email       text,
  message     text not null,
  created_at  timestamptz not null default now()
);

alter table public.contact_messages enable row level security;

-- ---------- Seed products ----------
insert into public.products (id, name, name_te, category, description, art, badge, variants, sort_order) values
  ('murukulu',          'Murukulu',          'మురుకులు',            'spicy', 'Crunchy rice-flour spirals with sesame and ajwain, pressed by hand.',          'spiral',     'Bestseller',      '[{"w":"250g","p":180},{"w":"500g","p":340},{"w":"1kg","p":650}]',  1),
  ('gaarelu',           'Gaarelu',           'గారెలు',              'spicy', 'Golden urad dal rings with green chilli, ginger and curry leaves.',             'ring',       null,              '[{"w":"250g","p":200},{"w":"500g","p":380},{"w":"1kg","p":720}]',  2),
  ('boondi',            'Kara Boondi',       'కారా బూందీ',          'spicy', 'Tiny crisp gram-flour pearls tossed with peanuts and red chilli.',              'dots',       null,              '[{"w":"250g","p":160},{"w":"500g","p":300},{"w":"1kg","p":570}]',  3),
  ('sakinalu',          'Sakinalu',          'సకినాలు',             'spicy', 'Telangana''s classic sesame rings, hand-coiled and slow-fried.',                'loops',      'Festive Special', '[{"w":"250g","p":220},{"w":"500g","p":420},{"w":"1kg","p":800}]',  4),
  ('laddulu',           'Laddulu',           'లడ్డూలు',             'sweet', 'Melt-in-the-mouth boondi laddus with pure ghee, cashew and cardamom.',          'ball',       'Bestseller',      '[{"w":"250g","p":240},{"w":"500g","p":460},{"w":"1kg","p":880}]',  5),
  ('nuvvula-laddu',     'Nuvvula Laddu',     'నువ్వుల లడ్డు',       'sweet', 'Roasted sesame and jaggery laddus — rich in iron, full of crunch.',              'sesameball', null,              '[{"w":"250g","p":260},{"w":"500g","p":500},{"w":"1kg","p":950}]',  6),
  ('neyyi-biscuits',    'Neyyi Biscuits',    'నెయ్యి బిస్కెట్లు',   'sweet', 'Buttery ghee biscuits that crumble softly with every bite.',                    'biscuit',    null,              '[{"w":"250g","p":280},{"w":"500g","p":540},{"w":"1kg","p":1040}]', 7),
  ('ariselu',           'Ariselu',           'అరిసెలు',             'sweet', 'Traditional jaggery-rice discs studded with sesame, made the old way.',         'disc',       'Festive Special', '[{"w":"250g","p":300},{"w":"500g","p":580},{"w":"1kg","p":1100}]', 8),
  ('garjalu',           'Garjalu',           'గర్జలు',              'sweet', 'Crisp crescent pastries stuffed with coconut, jaggery and dry fruits.',          'crescent',   null,              '[{"w":"250g","p":260},{"w":"500g","p":500},{"w":"1kg","p":960}]',  9),
  ('curry-leaves-podi', 'Curry Leaves Podi', 'కరివేపాకు పొడి',      'podi',  'Roasted curry leaves, lentils and garlic — perfect with hot rice and ghee.',    'curryleaf',  null,              '[{"w":"100g","p":150},{"w":"250g","p":350}]',                      10),
  ('moringa-podi',      'Moringa Podi',      'మునగాకు పొడి',        'podi',  'Nutrient-dense drumstick leaf powder with a gentle spicy kick.',                 'moringa',    'Healthy Pick',    '[{"w":"100g","p":180},{"w":"250g","p":420}]',                      11)
on conflict (id) do update set
  name = excluded.name, name_te = excluded.name_te, category = excluded.category,
  description = excluded.description, art = excluded.art, badge = excluded.badge,
  variants = excluded.variants, sort_order = excluded.sort_order, updated_at = now();

-- Product photos live in client/public/products/<id>.jpg (only fills rows that have none yet)
update public.products set image_url = '/products/' || id || '.jpg' where image_url is null;
