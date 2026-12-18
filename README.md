# ANISHA ONE — Anisha Financial Services

One codebase for the website (anishafinancial.in), the admin CRM, the REST API and the ANISHA ONE mobile app (customer + staff).

| Part | Path | Tech |
|---|---|---|
| Website (home, categories, service pages, apply wizard, track, customer account) | `php/views`, `server/public` | PHP (live) — `server/` is the old Node version |
| Admin panel (CRM, 24 modules) | `admin/` → served at `/admin` | Vanilla JS SPA |
| REST API | `php/src/routes_*.php` → `/api/...` | PHP + PDO MySQL |
| Mobile app (customer + staff) | `mobile/` | React Native (Expo SDK 58) |
| Database | `server/schema.sql` (27 core tables + helpers) | MySQL 8 / MariaDB |

## Run locally

```bash
npm install
# MySQL: create database `anisha` and user, or set DATABASE_URL=mysql://user:pass@host:3306/anisha
JWT_SECRET=change-me ADMIN_PASSWORD=change-me node server/index.js
```
Tables are created and seeded automatically on first start.

## Environment variables

| Var | Purpose |
|---|---|
| `DATABASE_URL` / `MYSQL_URL` (or `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) | MySQL connection |
| `JWT_SECRET` | Login token signing (required in production) |
| `FILE_KEY` | AES-256 key seed for encrypted document storage |
| `UPLOAD_DIR` | Where encrypted uploads are stored (Railway: `/data/uploads` on a volume) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin login (seeded once). 2FA is set up on first login. |
| `STAFF_DEMO_PASSWORD` | Password for the seeded demo staff logins |
| `TEST_PASSWORD_ALL` | Testing only: sets all users' password once on start |

## Live hosting (BigRock cPanel) — PHP version

The live website, admin CRM and API run on **PHP** from the `php/` folder (BigRock shared hosting has no Node.js).
`php/` is a port of `server/` with the same database, the same API (`/api/...`) and the same pages, so the
admin panel (`admin/`), the mobile app and `server/public` (CSS, JS, images) are used unchanged.

**Make backend / page changes in `php/`** (`php/src/routes_*.php` for the API, `php/views/*.php` for pages).
`server/*.js` and `server/views/*.ejs` are the old Node version, kept only for reference; `server/schema.sql`
and `server/public/` are still used.

- Domain document root: `~/anisha/php/public` (this repo is cloned at `~/anisha`)
- Settings (DB, secrets, upload folder): `~/anisha-config.php` — outside the repo, never committed
- Auto-deploy: cPanel cron runs `deploy/pull.sh` every few minutes → `git pull` of `main`; new tables in
  `server/schema.sql` are created automatically. Log: `~/anisha-deploy.log`
- Encrypted documents: `~/anisha-data/uploads`
- One-time data import: `php php/cli/import.php --from=<old site URL>` (needs `MIGRATION_TOKEN`)

## Mobile app

```bash
cd mobile
npm install
npx expo start            # dev (Expo Go)
npx expo export -p web --output-dir dist   # web preview served at /app
npx eas-cli@latest build -p android --profile preview   # APK
```
API address for the phone app: `mobile/app.json → expo.extra.apiUrl`.

## Logins (mobile + password for every role)

- Customers: website `/login` or app → mobile + password (self sign-up with "Create account").
- Staff: app → "Staff login" → Staff ID or mobile + password. Created by admin in Admin → Staff.
- Admin / team lead: `/admin` → mobile or email + password.
- Everyone can change their own password after login; admin can set anyone's password (Admin → Staff / Customers → 🔑).
- `TEST_PASSWORD_ALL=<pw>` (env) sets every user's password once on start — for testing only, remove before launch.

## Phase 2 (not active yet)
Payment gateway automation, SMS / WhatsApp / FCM push providers, loan & insurance partner APIs, MF platform — only with partner approval.
