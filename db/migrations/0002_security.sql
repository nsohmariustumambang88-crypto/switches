-- Least-privilege grants for the app role `store_app` (created in Neon as a
-- read_write role). The site connects only as store_app; schema changes and
-- seeding run as the owner from a developer machine.
--
-- store_app can:  read and write rows the app needs — nothing else.
-- store_app can't: create/alter/drop anything, truncate, delete orders or
--                  accounts, rewrite order history, or edit/delete the audit log.
-- Re-run safe. Skipped (with a notice) if store_app doesn't exist yet.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'store_app') then
    raise notice 'store_app role not found; skipping grants';
    return;
  end if;

  -- Start from nothing, then grant table by table.
  execute 'revoke all on all tables in schema public from store_app';
  execute 'revoke all on all sequences in schema public from store_app';
  execute 'revoke all on all functions in schema public from store_app';
  execute 'revoke create on schema public from store_app';
  execute 'grant usage on schema public to store_app';

  -- Catalog and content: public reads + admin edits.
  execute 'grant select, insert, update, delete on categories, category_types, products, product_packs, ffl_dealers, authors, articles to store_app';
  execute 'grant select, insert, update on settings to store_app';

  -- Accounts: no deletes (deactivate instead), so a bug can't wipe customers.
  execute 'grant select, insert, update on users to store_app';

  -- Orders: no deletes; items and events are append-only history.
  execute 'grant select, insert, update on orders to store_app';
  execute 'grant select, insert on order_items, order_events to store_app';

  execute 'grant select, insert, delete on wishlists to store_app';
  execute 'grant select, insert on subscribers to store_app';

  -- Support messages (0006): buyers write them, the owner marks them handled; no deletes.
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'support_messages') then
    execute 'grant select, insert, update on support_messages to store_app';
  end if;

  -- Visitor analytics (0007): the owner can forget a visitor and clear old page views.
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'visitors') then
    execute 'grant select, insert, update, delete on visitors to store_app';
    execute 'grant select, insert, delete on page_views to store_app';
  end if;

  -- Audit log: write and read only — entries can never be edited or removed by the app.
  execute 'grant select, insert on audit_log to store_app';

  -- Identity columns need their sequences.
  execute 'grant usage on all sequences in schema public to store_app';

  -- The migration ledger is owner-only.
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = '_migrations') then
    execute 'revoke all on _migrations from store_app';
  end if;

  -- Tables added later get no automatic access: each migration grants explicitly.
  execute 'alter default privileges in schema public revoke all on tables from store_app';
  execute 'alter default privileges in schema public revoke all on sequences from store_app';
end $$;
