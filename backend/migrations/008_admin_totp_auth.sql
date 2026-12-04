-- Separate administrator identity and assurance from customer SMS authentication.
alter table users add column admin_username text;
alter table users add column admin_totp_ciphertext text;
alter table users add column admin_totp_last_step bigint;
alter table users add constraint admin_username_format check (admin_username is null or admin_username ~ '^[a-z0-9][a-z0-9_.-]{2,31}$');
alter table users add constraint admin_totp_pair check ((admin_username is null) = (admin_totp_ciphertext is null));
create unique index users_admin_username_unique on users(admin_username) where admin_username is not null;
alter table sessions add column admin_totp_verified_at timestamptz;
create table admin_enrollment_licenses (
  digest text primary key check (length(digest)=64),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  contact text not null,
  role text not null check (role in ('owner','manager')),
  existing_user_id uuid references users(id) on delete cascade,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create table admin_enrollments (
  digest text primary key check (length(digest)=64),
  license_digest text not null references admin_enrollment_licenses(digest) on delete cascade,
  username text not null,
  password_hash text not null,
  totp_ciphertext text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts between 0 and 5)
);
create index admin_enrollments_expiry on admin_enrollments(expires_at);
create index admin_enrollments_license on admin_enrollments(license_digest);

-- Latch strict mode after activation; losing the environment key must not restore legacy access.
create table admin_auth_policy (
  singleton boolean primary key default true check(singleton),
  activated_at timestamptz not null default now()
);
