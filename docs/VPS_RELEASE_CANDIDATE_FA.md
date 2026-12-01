# RAMEN — آماده‌سازی نصب عملیاتی (کاندیدا، بدون انتشار)
مقصد درخواست‌شده menu.shayra.ir است. با دامنه موجود shayran.ir اشتباه نشود. پیش از گواهی TLS و تغییر DNS نام دقیق، رکوردها و دسترسی پورت را تأیید کنید. پورت پیشنهادی محلی 3103 است، نه یک تخصیص تأییدشده. این بسته سرویس‌های دیگر VPS را تغییر نمی‌دهد.

## شاخه‌ها
main منبع انتشار VPS؛ Developer منبع توسعه و نمایش عمومی Pages. ابتدا تنظیم GitHub Settings → Pages را از منبع قبلی به Developer و / (root) تغییر دهید. اجرای قبلی Pages به main مرتبط بوده است؛ تنظیم واقعی از API موجود قابل خواندن/تغییر نبود. تا تأیید جداسازی، تغییر main یا Merge انجام نشود. هیچ PR قدیمی خودکار ادغام نشود. Pages فقط برای داده نمونه است.

## بسته نصب
فایل compose.vps.yml و ops/Dockerfile.vps جدا از compose توسعه هستند. پایگاه داده پورت عمومی ندارد، برنامه به loopback متصل می‌شود، کوکی HTTPS اجباری است و SMS تا تنظیم و فعال‌سازی مالک خاموش می‌ماند. تصاویر بارگذاری‌شده و دیتابیس volume مستقل دارند. در image عملیاتی meta production و service worker بدون کش نمونه درج می‌شود؛ خطای 404 API نباید موجب نمایش پنل demo شود. منابع اصلی Demo تغییری در رفتار پیش‌فرض ندارند.

پیش از نصب در محیط ایزوله (بدون مشتری واقعی) با Node 22 و Docker Compose:
- npm run qa
- npm run qa:db
- npm --prefix backend ci
- تست مرورگر مشتری و ادمین و HTTP احراز هویت با PostgreSQL اختصاصی
- خارج از checkout فایل محرمانه با mode 0600 بسازید؛ سه خروجی مستقل openssl rand -hex 32 برای RAMEN_DB_PASSWORD، PHONE_AUTH_SECRET و PHONE_AUTH_SMS_CONFIG_KEY.
- docker compose --env-file /path/to/private.env -f compose.vps.yml config --quiet
- docker compose --env-file /path/to/private.env -f compose.vps.yml build
- docker compose --env-file /path/to/private.env -f compose.vps.yml up -d db
- docker compose --env-file /path/to/private.env -f compose.vps.yml run --rm app node backend/migrate.mjs
- فقط در محیط تست خالی با داده نمونه، BOOTSTRAP_ADMIN_EMAIL و BOOTSTRAP_ADMIN_PASSWORD را از محیط خصوصی تزریق و seed را یک بار اجرا کنید؛ seed فعلی داده نمایشی و مالک می‌سازد و برای دیتابیس مشتری واقعی مناسب نیست.
- سپس app را بالا آورید و health، ورود مالک، رد درخواست بدون نشست، CSRF، عدم باز شدن فایل‌های خصوصی، آپلود و همگام‌سازی منو را تست کنید.
- Nginx نمونه فقط پس از تأیید پورت، TLS و CDN فعال شود؛ مسیرهای /api و /admin و HTML احراز هویت‌شده در CDN کش نشوند.
- قبل از ارتقا backup واقعی pg_dump، فایل‌های upload، کلید رمزگذاری SMS و تست restore انجام شود؛ کلید و backup محرمانه خارج از Git نگهداری شوند. نسخه runtime/image قبلی برای rollback نگه داشته شود.

## موانع انتشار عملیاتی
Fastify محلی همه قراردادهای API سفارش، میز و QR امضاشده، پرداخت و Connect پیاده‌شده در مسیر دیگر را ارائه نمی‌کند. پیش از انتشار تجاری باید قرارداد frontend/API و تست یکپارچه کامل شود؛ هیچ موفقیت فرضی یا demo جایگزین این تست نیست. OTP واقعی عمداً خاموش است؛ مطابق docs/MELIPAYAMAK_VPS.md از پنل مالک تنظیم می‌شود و بعد با شماره کنترل‌شده آزمایش خواهد شد. راه‌اندازی واقعی مالک بدون داده نمایشی و backup/restore باید جداگانه اعتبارسنجی شود. این commit صرفاً کاندیدای بسته‌بندی است؛ Docker، DNS، Nginx، پرداخت و PostgreSQL در این مرحله اجرا یا تأیید نشده‌اند.
