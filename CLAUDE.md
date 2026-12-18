# ANISHA ONE

- Live site: www.anishafinancialservices.com on BigRock cPanel, **PHP** (`php/`). Make backend and page changes there:
  API in `php/src/routes_*.php`, pages in `php/views/*.php`, shared helpers in `php/src/core.php`.
- `server/*.js` and `server/views/*.ejs` are the old Node version (reference only). Still used: `server/schema.sql`
  (tables, created automatically on deploy), `server/public/` (site CSS/JS/images).
- `admin/` (admin CRM SPA) and `mobile/` (Expo app, API URL in `mobile/app.json`) talk to the same `/api`.
- Pushing to `main` goes live within a few minutes (cPanel cron → `deploy/pull.sh`). Keep the API responses
  identical in shape: the admin panel and the installed mobile app depend on them.
- Never commit secrets; server settings live in `~/anisha-config.php` on the host.
