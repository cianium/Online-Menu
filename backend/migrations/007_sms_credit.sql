-- Store the last provider-reported credit, not a real-time balance.
alter table restaurant_sms_settings add column if not exists last_credit varchar(32)
 check(last_credit is null or last_credit ~ '^[0-9]+(\.[0-9]+)?$');
