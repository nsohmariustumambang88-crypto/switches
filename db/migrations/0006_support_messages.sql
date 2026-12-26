-- Support messages: the "Talk to support" form on the checkout screen (and,
-- later, the chat assistant) saves what the buyer asked and how to reach them.
-- The owner reads them in Admin → Messages and marks them handled.
-- store_app's grant is in 0002_security.sql, which re-runs after every migrate.
create table if not exists support_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 120),
  email       text not null check (email = lower(email) and length(email) <= 200),
  phone       text check (length(phone) <= 40),
  contact_by  text not null default 'email' check (contact_by in ('email', 'call', 'text')),
  message     text not null check (length(message) between 1 and 2000),
  -- Where it was sent from (checkout, chat…) and what was in the cart then.
  source      text not null default 'checkout' check (length(source) <= 40),
  cart        jsonb,
  ip          text check (length(ip) <= 64),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz
);

create index if not exists support_messages_open_idx on support_messages (created_at desc) where handled_at is null;
