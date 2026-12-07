-- Store schema for Neon Postgres. Applied by `npm run db:migrate` as the owner role.
-- Idempotent where practical. The app itself connects as the least-privilege
-- role `store_app` (see 0002_security.sql); it can never change this schema.

-- ── Catalog ──────────────────────────────────────────────────────────────
create table if not exists categories (
  id               text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name             text not null check (length(name) between 1 and 80),
  short            text not null check (length(short) between 1 and 40),
  blurb            text not null default '',
  sort             int  not null default 0,
  meta_title       text,
  meta_description text,
  intro            text
);

create table if not exists category_types (
  category_id text not null references categories(id) on update cascade on delete cascade,
  id          text not null check (id ~ '^[a-z0-9-]{2,40}$'),
  name        text not null check (length(name) between 1 and 80),
  sort        int  not null default 0,
  primary key (category_id, id)
);

create table if not exists products (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120),
  name         text not null check (length(name) between 2 and 200),
  brand        text not null check (length(brand) between 1 and 80),
  category_id  text not null references categories(id) on update cascade,
  type         text not null,
  caliber      text,
  price        numeric(10,2) not null check (price >= 0),
  compare_at   numeric(10,2) check (compare_at >= 0),
  rating       numeric(2,1) not null default 0 check (rating between 0 and 5),
  reviews      int  not null default 0 check (reviews >= 0),
  image        text not null,
  photo        text check (photo in ('light', 'scene')),
  figure_label text not null default '',
  figure_value text not null default '',
  strip        text[] not null default '{}',
  description  text not null default '',
  summary      text check (length(summary) <= 200),
  meta_title   text check (length(meta_title) <= 80),
  image_alt    text check (length(image_alt) <= 200),
  mpn          text check (length(mpn) <= 60),
  gtin         text check (gtin ~ '^(\d{8}|\d{12,14})$'),
  specs        jsonb not null default '[]'::jsonb check (jsonb_typeof(specs) = 'array'),
  ffl          boolean not null default false,
  notice       text,
  trending     boolean not null default false,
  active       boolean not null default true,
  stock        int not null default 0 check (stock >= 0),
  sort         int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists products_category_idx on products (category_id) where active;
create index if not exists products_trending_idx on products (trending) where active and trending;

create table if not exists product_packs (
  product_id uuid not null references products(id) on delete cascade,
  rounds     int  not null check (rounds > 0),
  price      numeric(10,2) not null check (price >= 0),
  primary key (product_id, rounds)
);

-- ── FFL dealers ──────────────────────────────────────────────────────────
create table if not exists ffl_dealers (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(name) between 2 and 160),
  license_no   text,
  address      text not null,
  city         text not null,
  state        char(2) not null check (state ~ '^[A-Z]{2}$'),
  zip          text not null check (zip ~ '^\d{5}(-\d{4})?$'),
  phone        text,
  email        text,
  transfer_fee numeric(8,2) check (transfer_fee >= 0),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ── Customer accounts ────────────────────────────────────────────────────
-- password_hash: pbkdf2-sha256:<iterations>:<salt>:<hash>. Plaintext is never stored.
-- session_version: bump to sign the account out everywhere (revokes all cookies).
create table if not exists users (
  id              uuid primary key default gen_random_uuid(),
  email           text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  password_hash   text not null check (password_hash like 'pbkdf2-sha256:%'),
  full_name       text check (length(full_name) <= 120),
  role            text not null default 'customer' check (role in ('customer', 'admin')),
  session_version int  not null default 1,
  created_at      timestamptz not null default now(),
  last_sign_in_at timestamptz
);

-- ── Orders ───────────────────────────────────────────────────────────────
create table if not exists orders (
  id             text primary key check (id ~ '^CB\d{5}$'),
  user_id        uuid references users(id) on delete set null,
  email          text not null check (email = lower(email)),
  status         text not null default 'placed' check (status in ('placed', 'shipped', 'at-ffl', 'complete', 'cancelled')),
  subtotal       numeric(10,2) not null check (subtotal >= 0),
  shipping       numeric(10,2) not null check (shipping >= 0),
  total          numeric(10,2) not null check (total >= 0),
  billing        jsonb not null check (jsonb_typeof(billing) = 'object'),
  ffl_dealer_id  uuid references ffl_dealers(id) on delete set null,
  ffl_snapshot   jsonb,
  payment_method text not null check (payment_method in ('card', 'ach')),
  delivery       text not null default 'standard' check (delivery in ('standard', 'express')),
  carrier        text,
  tracking       text,
  attested_at    timestamptz not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists orders_user_idx on orders (user_id, created_at desc);
create index if not exists orders_created_idx on orders (created_at desc);

create table if not exists order_items (
  id         bigint generated always as identity primary key,
  order_id   text not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  slug       text not null,
  name       text not null,
  image      text not null,
  ffl        boolean not null default false,
  qty        int not null check (qty between 1 and 99),
  rounds     int check (rounds > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0)
);
create index if not exists order_items_order_idx on order_items (order_id);

create table if not exists order_events (
  id         bigint generated always as identity primary key,
  order_id   text not null references orders(id) on delete cascade,
  status     text not null check (status in ('placed', 'shipped', 'at-ffl', 'complete', 'cancelled')),
  note       text check (length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on order_events (order_id, created_at);

create table if not exists wishlists (
  user_id    uuid not null references users(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ── Settings ─────────────────────────────────────────────────────────────
create table if not exists settings (
  key        text primary key check (key in ('store', 'shipping', 'preview')),
  value      jsonb not null check (jsonb_typeof(value) = 'object'),
  updated_at timestamptz not null default now()
);

-- ── /learn guides ────────────────────────────────────────────────────────
create table if not exists authors (
  slug        text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  kind        text not null default 'person' check (kind in ('person', 'team')),
  role        text,
  bio         text,
  credentials text,
  url         text,
  created_at  timestamptz not null default now()
);

create table if not exists articles (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  pillar           text not null check (pillar in ('buying-online', 'handguns', 'ammo', 'triggers', 'reference', 'updates')),
  title            text not null,
  meta_title       text,
  description      text not null default '',
  body             text not null default '',
  cover            text,
  cover_alt        text,
  author_slug      text references authors(slug) on update cascade on delete set null,
  reviewer         text,
  reviewed_at      date,
  sources          jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  changelog        jsonb not null default '[]'::jsonb check (jsonb_typeof(changelog) = 'array'),
  related_products text[] not null default '{}',
  status           text not null default 'draft' check (status in ('draft', 'published')),
  published_at     timestamptz,
  updated_at       timestamptz not null default now(),  -- set by the app only when content changes
  created_at       timestamptz not null default now(),
  unique (pillar, slug)
);
create index if not exists articles_published_idx on articles (published_at desc) where status = 'published';

-- ── Email list ───────────────────────────────────────────────────────────
create table if not exists subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email)),
  country    text check (length(country) <= 60),
  source     text check (length(source) <= 40),
  created_at timestamptz not null default now()
);

-- ── Audit log (append-only for the app role) ─────────────────────────────
create table if not exists audit_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  text not null,
  action text not null,
  target text,
  detail jsonb,
  ip     text
);
create index if not exists audit_log_at_idx on audit_log (at desc);

-- ── updated_at maintenance ───────────────────────────────────────────────
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Products: updated_at drives sitemap <lastmod>, so it only moves on content
-- edits, not on every stock decrement (stock counts only when it crosses 0).
create or replace function touch_product_content() returns trigger language plpgsql as $$
begin
  if (to_jsonb(new) - array['stock', 'sort', 'updated_at']) is distinct from (to_jsonb(old) - array['stock', 'sort', 'updated_at'])
     or ((new.stock > 0) is distinct from (old.stock > 0)) then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;
  return new;
end $$;

drop trigger if exists products_touch on products;
create trigger products_touch before update on products for each row execute function touch_product_content();
drop trigger if exists ffl_dealers_touch on ffl_dealers;
create trigger ffl_dealers_touch before update on ffl_dealers for each row execute function touch_updated_at();
drop trigger if exists orders_touch on orders;
create trigger orders_touch before update on orders for each row execute function touch_updated_at();
