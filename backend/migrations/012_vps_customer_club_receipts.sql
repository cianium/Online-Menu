-- Optional customer attribution and additive, actual point-of-sale receipts.
alter table vps_qr_orders add column customer_user_id uuid references users(id) on delete set null;
create index vps_qr_orders_customer_history on vps_qr_orders(restaurant_id,customer_user_id,submitted_at desc) where customer_user_id is not null;

create table vps_club_members (
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  internal_note text not null default '' check (char_length(internal_note) <= 500),
  note_version integer not null default 1 check (note_version > 0),
  primary key (restaurant_id,user_id)
);
create index vps_club_members_recent on vps_club_members(restaurant_id,joined_at desc,user_id);

-- A received payment and a full refund are separate, append-only facts.
-- A completed kitchen ticket alone is never evidence of receipt.
alter table vps_qr_orders add constraint vps_qr_orders_restaurant_id_unique unique (restaurant_id,id);
create table vps_receipt_events (
  restaurant_id uuid not null,
  order_id uuid not null,
  event_type text not null check (event_type in ('received','refunded')),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  currency_exponent smallint not null check (currency_exponent between 0 and 3),
  amount_minor bigint not null check (amount_minor between 1 and 9007199254740991),
  method text not null check (method in ('cash','terminal')),
  actor_user_id uuid references users(id) on delete set null,
  external_reference text not null default '' check (char_length(external_reference) <= 80),
  recorded_at timestamptz not null default now(),
  primary key (restaurant_id,order_id,event_type),
  foreign key (restaurant_id,order_id) references vps_qr_orders(restaurant_id,id) on delete restrict
);
create index vps_receipt_events_report on vps_receipt_events(restaurant_id,recorded_at,currency_code,currency_exponent);
