-- The firearm-orders switch (Admin → Settings) is stored as settings key 'firearms'.
alter table settings drop constraint if exists settings_key_check;
alter table settings add constraint settings_key_check
  check (key in ('store', 'shipping', 'preview', 'firearms'));
