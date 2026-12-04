-- Standalone RAMEN owner enrollment. The existing user/membership/session model is retained.
create table owner_auth_credentials (
  user_id uuid primary key references users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_][a-z0-9_.-]{2,31}$'),
  encrypted_totp text not null,
  last_used_step bigint not null check (last_used_step >= 0),
  created_at timestamptz not null default now()
);
create table owner_auth_enrollments (
  restaurant_id uuid primary key references restaurants(id) on delete cascade,
  token_hash text not null unique check (length(token_hash)=64),
  username text not null,
  email text,
  phone text,
  password_hash text not null,
  encrypted_totp text not null,
  setup_proof text not null check (length(setup_proof)=64),
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts between 0 and 8),
  check (email is not null or phone is not null)
);
create table owner_auth_recovery (
  user_id uuid not null references owner_auth_credentials(user_id) on delete cascade,
  code_hash text not null check (length(code_hash)=64),
  consumed_at timestamptz,
  primary key(user_id,code_hash)
);
create table owner_auth_limits (
  key text primary key check (length(key)=64),
  window_start timestamptz not null,
  hits integer not null check (hits>0)
);
create index owner_auth_limits_expiry on owner_auth_limits(window_start);
