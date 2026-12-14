-- Crypto payments through NOWPayments. Card and ACH stay valid for old rows;
-- new orders are BTC or ETH. Additive only: no data is changed or removed.

alter table orders drop constraint if exists orders_payment_method_check;
alter table orders add constraint orders_payment_method_check
  check (payment_method in ('card', 'ach', 'btc', 'eth'));

alter table orders add column if not exists payment_status text not null default 'none';
alter table orders drop constraint if exists orders_payment_status_check;
alter table orders add constraint orders_payment_status_check
  check (payment_status in ('none', 'waiting', 'confirming', 'partially_paid', 'paid', 'failed', 'expired'));

-- NOWPayments' payment id, the coin amount it quoted and the one-time address.
alter table orders add column if not exists payment_id         text;
alter table orders add column if not exists pay_amount         numeric(30, 12);
alter table orders add column if not exists pay_address        text;
alter table orders add column if not exists paid_at            timestamptz;
-- Last time the status was read from NOWPayments (throttles the payment page's checks).
alter table orders add column if not exists payment_checked_at timestamptz;

create unique index if not exists orders_payment_id_key on orders (payment_id) where payment_id is not null;
create index if not exists orders_payment_open_idx on orders (payment_status)
  where payment_status in ('waiting', 'confirming', 'partially_paid');
