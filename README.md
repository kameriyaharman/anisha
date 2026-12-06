# ANISHA ONE — Anisha Financial Services

One codebase for the website (anishafinancial.in), the admin CRM, the REST API and the ANISHA ONE mobile app (customer + staff).

| Part | Path | Tech |
|---|---|---|
| Website (home, categories, service pages, apply wizard, track, customer account) | `server/views`, `server/public` | Node.js + Express + EJS |
| Admin panel (CRM, 24 modules) | `admin/` → served at `/admin` | Vanilla JS SPA |
| REST API | `server/routes` → `/api/...` | Express, MySQL (mysql2) |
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

## Moving the web part to Linux (cPanel) hosting

1. cPanel → **Setup Node.js App** → Node 18+, application root = this folder, startup file `server/index.js`.
2. cPanel → **MySQL Databases** → create DB + user, then add the env vars above in the Node.js app screen.
3. Run `npm install` from the Node.js app screen, then restart. Tables are created on first start.
4. Point `anishafinancial.in` to the app. Admin panel is at `/admin`, app web preview at `/app`.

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
