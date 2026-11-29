# Meli Payamak — VPS installation
This is implemented for the Fastify/PostgreSQL single-restaurant installation. Existing Supabase Edge Functions and the environment-driven HTTPS SMS adapter are not migrated or modified.
1. Back up PostgreSQL and apply backend migration 006.
2. Generate two distinct random secrets with `openssl rand -hex 32`. Set PHONE_AUTH_SECRET and PHONE_AUTH_SMS_CONFIG_KEY in backend/.env (mode 0600, never Git). Keep PHONE_AUTH_ENABLED=false for managed SMS.
3. Sign in as the real owner and open Settings > Meli Payamak. Enter username, API key/web-service password, and approved Body ID. The template must accept one six-digit code parameter. Save: SMS remains disabled.
4. Check account credit explicitly. This contacts Meli Payamak but sends no SMS and does not validate the template. Enable only after confirming the approved template and credentials. Validate real delivery with a controlled Iranian mobile number; verify rate limits, expiry, resend and role routing. Disable immediately if validation fails.
5. Existing owner password remains available at /admin/?recovery=1 for recovery. Use a strong unique password, TLS and a rate-limited admin login. Other password users are blocked while managed SMS is enabled.
Credentials are encrypted with AES-256-GCM and returned only as a redacted DTO. Back up the encryption key separately; do not rotate it without decrypt/re-encrypt migration. No external calls or SMS occur on save. This adapter supports Iranian mobile numbers only. Do not activate in multi-restaurant installations or on a standalone Demo.
Provider contract: https://github.com/Melipayamak/melipayamak-Asp.net-Core/blob/master/RestClientAsync.cs
