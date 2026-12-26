-- Firearm orders: buyers can enter their own FFL dealer at checkout (stored in
-- orders.ffl_snapshot with its license number). The owner confirms the dealer's
-- license (ATF FFL eZ Check + a signed copy) before the order can ship; this
-- records when. store_app's existing update grant on orders covers the column.
alter table orders add column if not exists ffl_verified_at timestamptz;
