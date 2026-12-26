-- Visitor analytics (Admin → Audience): one row per browser, one per page view,
-- and the visitor an order came from ("path to purchase").
-- No IP address is stored anywhere. Additive: older code never reads these.
-- store_app's grants are in 0002_security.sql, which re-runs after every migrate.
create table if not exists visitors (
  id            integer generated always as identity primary key,
  token         text not null unique check (token ~ '^[0-9a-f]{32}$'),
  email         text check (email = lower(email) and length(email) <= 200),
  country       text,
  region        text,
  city          text,
  device        text,
  source        text not null default 'direct',
  landing_path  text,
  last_path     text,
  view_count    integer not null default 0,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
create index if not exists visitors_last_seen_idx on visitors (last_seen_at desc);

create table if not exists page_views (
  id          bigint generated always as identity primary key,
  visitor_id  integer not null references visitors(id) on delete cascade,
  path        text not null check (length(path) <= 300),
  referrer    text,
  occurred_at timestamptz not null default now()
);
create index if not exists page_views_visitor_idx on page_views (visitor_id, occurred_at);
create index if not exists page_views_occurred_idx on page_views (occurred_at);

alter table orders add column if not exists visitor_id integer references visitors(id) on delete set null;
create index if not exists orders_visitor_idx on orders (visitor_id) where visitor_id is not null;

-- Admin → Audience: recording on/off and retention, kept with the other settings.
alter table settings drop constraint if exists settings_key_check;
alter table settings add constraint settings_key_check check (key in ('store', 'shipping', 'preview', 'firearms', 'analytics'));
