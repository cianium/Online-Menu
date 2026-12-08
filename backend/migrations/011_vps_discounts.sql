-- Connected table orders retain immutable discount snapshots.
create table vps_order_discounts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,23}$'),
  percent integer not null check (percent between 1 and 99),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  min_subtotal_minor bigint not null default 0 check (min_subtotal_minor between 0 and 9007199254740991),
  max_uses integer check (max_uses between 1 and 1000000),
  used_count integer not null default 0 check (used_count>=0 and (max_uses is null or used_count<=max_uses)),
  starts_at timestamptz not null default now(),
  ends_at timestamptz check (ends_at is null or ends_at>starts_at),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id,code)
);
alter table vps_qr_orders
  add column subtotal_minor bigint,
  add column discount_minor bigint not null default 0,
  add column discount_code text,
  add constraint vps_qr_price_snapshot check (
    (subtotal_minor is null and discount_minor=0 and discount_code is null)
    or (subtotal_minor is not null and subtotal_minor between 1 and 9007199254740991 and discount_minor>=0
      and subtotal_minor-discount_minor=total_minor
      and ((discount_minor=0 and discount_code is null) or
        (discount_minor>0 and discount_code is not null and discount_code ~ '^[A-Z0-9][A-Z0-9_-]{1,23}$')))
  );
