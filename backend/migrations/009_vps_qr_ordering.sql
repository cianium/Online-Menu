-- Additive local Fastify commerce schema. Existing data and hosted Supabase schema are untouched.
create table if not exists vps_qr_settings (
  restaurant_id uuid primary key references restaurants(id) on delete cascade,
  signing_key bytea not null default gen_random_bytes(32) check (octet_length(signing_key)=32),
  enabled boolean not null default false
);

create table if not exists vps_qr_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  active boolean not null default true,
  qr_version integer not null default 1 check (qr_version>0),
  created_at timestamptz not null default now(),
  unique (restaurant_id,code),
  unique (restaurant_id,id)
);

create table if not exists vps_qr_sessions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null,
  table_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  qr_version integer not null check (qr_version>0),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  foreign key (restaurant_id,table_id) references vps_qr_tables(restaurant_id,id),
  unique(restaurant_id,id)
);
create index if not exists vps_qr_active_sessions on vps_qr_sessions(restaurant_id,table_id) where revoked_at is null;

create table if not exists vps_qr_orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  restaurant_id uuid not null,
  session_id uuid not null,
  idempotency_key text not null,
  fingerprint text not null,
  status text not null default 'submitted'
    check (status in ('submitted','accepted','preparing','ready','served','delivered','completed','rejected','cancelled')),
  version integer not null default 1 check (version>0),
  table_name text not null,
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  currency_exponent integer not null check (currency_exponent between 0 and 3),
  total_minor bigint not null check (total_minor between 1 and 9007199254740991),
  notes text,
  items jsonb not null check (jsonb_typeof(items)='array'),
  submitted_at timestamptz not null default now(),
  foreign key (restaurant_id,session_id) references vps_qr_sessions(restaurant_id,id),
  unique (session_id,idempotency_key)
);
create index if not exists vps_qr_restaurant_orders on vps_qr_orders(restaurant_id,submitted_at desc);
