-- Track provider acceptance separately from the account credit check.
alter table restaurant_sms_settings
  add column if not exists template_checked_at timestamptz;
