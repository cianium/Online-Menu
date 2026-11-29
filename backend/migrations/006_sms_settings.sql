-- Single-restaurant VPS SMS settings, intentionally disabled by default.
create table if not exists restaurant_sms_settings (
 restaurant_id uuid primary key references restaurants(id) on delete cascade,
 username varchar(128) not null,
 password_ciphertext text not null,
 body_id integer not null check(body_id > 0),
 enabled boolean not null default false,
 checked_at timestamptz,
 version integer not null default 1 check(version > 0),
 updated_at timestamptz not null default now(),
 check(not enabled or checked_at is not null)
);
revoke all on restaurant_sms_settings from public;
