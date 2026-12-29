# VeFixx — Field Attendance & Live Tracking

Two apps wired to one backend:

| Project | Stack | Purpose |
|---|---|---|
| `field-attendance-payroll-admin` | React + Vite + Tailwind + Express + PostgreSQL | Admin web dashboard + REST/Socket.io server |
| `field-attendance-live-tracking` | React Native + Expo | Mobile employee app |

---

## Architecture

```
┌─────────────────────┐       HTTP + Socket.io       ┌─────────────────────────┐
│  Mobile App (Expo)  │ ◄──────────────────────────► │  Express Server :4000   │
│  field-attendance-  │                               │  /api/auth              │
│  live-tracking      │                               │  /api/attendance        │
└─────────────────────┘                               │  /api/employee          │
                                                       │  /api/admin             │
┌─────────────────────┐       Vite proxy :5173        │  /socket.io             │
│  Admin Web (React)  │ ◄──────────────────────────► └─────────────────────────┘
│  field-attendance-  │                                           │
│  payroll-admin/src  │                               ┌───────────────────────┐
└─────────────────────┘                               │  PostgreSQL :5432      │
                                                       │  database: vefixx      │
                                                       └───────────────────────┘
```

---

## Prerequisites

- Node.js 18+
- PostgreSQL 14+ running locally
- Create a database: `createdb vefixx`

---

## 1 — Start the backend

```powershell
cd field-attendance-payroll-admin\server

# Install dependencies
npm install

# Run migrations (creates all tables)
npm run migrate

# Seed demo data (admin + employees + sites)
npm run seed

# Start the dev server on http://localhost:4000
npm run dev
```

**Credentials after seed:**
| Role | Email | Password |
|---|---|---|
| Admin | `admin@acmetech.in` | `Admin@123` |
| Employee | `arjun.sharma@acmetech.in` | `Employee@123` |

---

## 2 — Start the admin web dashboard

```powershell
cd field-attendance-payroll-admin

# Install dependencies
npm install

# Start Vite dev server on http://localhost:5173
npm run dev
```

The Vite dev server proxies all `/api` and `/socket.io` calls to `http://localhost:4000` automatically.

---

## 3 — Start the mobile app

```powershell
cd field-attendance-live-tracking

# Install dependencies
npm install --legacy-peer-deps

# Start Expo (web)
npm run web

# Or press 'w' in the Expo terminal to open in browser
npx expo start
```

The mobile app always uses the live server. It reads `EXPO_PUBLIC_API_URL` from `.env` (set to `http://localhost:4000` for web dev). Restart Expo after changing `.env`.

> **Physical device / Android emulator:**
> - Android emulator: set `EXPO_PUBLIC_API_URL=http://10.0.2.2:4000`
> - Physical device: the app defaults to `http://192.168.0.101:4000` (this PC's LAN IP). The PC server must be running and the phone must be on the same Wi-Fi. You can change the API Base URL in **Backend Connection** on the login or profile screen.

---

## Connection flow

1. Mobile employee opens app → **Login screen** → POST `/api/auth/login`
2. JWT token stored securely on device
3. App loads assigned site → GET `/api/employee/my-site`
4. GPS tracks location; geofence check runs client-side
5. Employee taps Clock In → takes selfie → POST `/api/attendance/punch-in` (multipart: GPS fields + `image` file)
6. Server validates: mock GPS → accuracy → geofence → stores to DB → returns attendance record
7. Socket.io emits `location:update` every 30s → server stores ping → broadcasts `admin:staff_location` to admins
8. Admin dashboard receives live positions via Socket.io and polls every 15s via REST
9. Employee taps Clock Out → selfie → POST `/api/attendance/punch-out` → salary computed server-side

---

## API field compatibility

The mobile app sends `accuracy` (not `gps_accuracy`) and `image` (not `selfie`). The server accepts both:

| Mobile field | Server field | Notes |
|---|---|---|
| `accuracy` | `gps_accuracy` | Server accepts both |
| `image` | `selfie` | Server accepts both multipart field names |
| `lat/lng` | `lat/lng` | Same |
| `is_mocked` | `is_mocked` | Same |

---

## Currency

All monetary values use **Indian Rupees (₹)**.  
Both apps use `en-IN` locale with `INR` currency code.

---

## Environment variables

### Backend (`server/.env`)
```
DATABASE_URL=postgres://postgres:postgres@localhost:5432/vefixx
JWT_SECRET=vefixx-dev-secret-change-in-production
JWT_EXPIRES_IN=12h
PORT=4000
UPLOAD_DIR=uploads
PUBLIC_BASE_URL=http://localhost:4000
CORS_ORIGIN=*
```

### Admin web (`.env`)
```
VITE_API_URL=http://localhost:4000
```

### Mobile app (`.env` in field-attendance-live-tracking)
```
EXPO_PUBLIC_API_URL=http://localhost:4000
```

---

## Deploy on Vercel

Vercel serves the admin web app and the serverless API from `field-attendance-payroll-admin`.

1. Import the repository in Vercel.
2. Set **Root Directory** to `field-attendance-payroll-admin`.
3. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`. `vercel.json` already adds the SPA rewrite and the install command.
4. Add the environment variables from `field-attendance-payroll-admin/.env.example`:
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` — frontend realtime client.
   - `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — serverless API database access.
   - `JWT_SECRET` — set a long random value.
   - `RESEND_API_KEY`, `EMAIL_FROM` — email OTP codes. Without `RESEND_API_KEY`, codes print in the Vercel function logs. `EMAIL_FROM` is required when `RESEND_API_KEY` is set (no fallback to onboarding@resend.dev). Verify the sender domain in Resend.
   - `APP_URL` — public site URL, defaults to `https://vefixx.com`. Used for links in emails (unsubscribe, reset).
   - `ALLOWED_ORIGINS` — optional extra origins allowed to call the API.
   - `YOUPI_API_URL`, `YOUPI_MERCHANT_ID`, `YOUPI_WEBHOOK_SECRET` — YouPI-PG UPI payment gateway (see below).
   - `GEMINI_API_KEY`, `GEMINI_MODEL` — optional free Google AI Studio key for the AI insight summary.
   - `AUTOMATION_SECRET` — shared secret (16+ characters) for the n8n automation endpoints.
5. Run the SQL migrations on the Supabase database, in order (all files in `server/migrations/`):
   `001_init.sql` through `011_payment_orders_and_webhooks.sql`. Each file is safe to run more than once.
6. Deploy.

## UPI subscription payments (YouPI-PG)

Billing page: `/billing` in HRMS. The admin picks a plan and months, the server creates an order, calls `POST {YOUPI_API_URL}/api/v1/payments` with the `X-Merchant-Id` header, and redirects the browser to the YouPI checkout page.

1. Self-host YouPI-PG (see `docs/INSTALLATION.md` in its repo) and create a merchant in the YouPI merchant admin.
2. Set the webhook URL in the YouPI merchant admin to `https://vefixx.com/api/billing/youpi-webhook`.
3. Add `YOUPI_API_URL`, `YOUPI_MERCHANT_ID` and `YOUPI_WEBHOOK_SECRET` in Vercel.
4. Run migration `011_payment_orders_and_webhooks.sql`.

Payment confirmation follows the YouPI rule: the plan is marked paid only on a signed webhook with `event = RECONCILED`, `method = UPI` and `settlementState = RECONCILED`, with a matching order id and amount. `OBSERVED_SUCCESS` only sets the order to `awaiting_reconciliation`. Import the bank statement CSV in the YouPI merchant admin so paid orders reconcile. Webhook retries are ignored by delivery id.

## Fake-GPS location-jump check

Besides the phone's mock-location flag, the server now compares every punch and every live ping with the last stored ping. A move that needs more than 250 km/h over 500 m or more is rejected with `403 LOCATION_SPOOF_SUSPECTED` and logged as a `LOCATION_JUMP` alert.

## AI insights (free Gemini)

`GET /api/admin/insights` returns rule-based insights: open shifts over 12 hours, 3+ late arrivals in 7 days, fake-GPS alerts, leave requests pending over 48 hours, employees not punched in after 11:00 IST, and 2+ hours overtime. If `GEMINI_API_KEY` is set, a short plain-English summary is added from the aggregated numbers only. The dashboard shows these in the **Smart insights** panel.

## n8n automation

Import the ready workflows from `automation/n8n/` into n8n (self-hosted is free): daily attendance summary at 7 PM IST, missing punch-in/punch-out reminders, trial/plan expiry reminders, and pending leave reminders. Set `AUTOMATION_SECRET` in Vercel and `VEFIXX_AUTOMATION_SECRET` in n8n. See `automation/n8n/README.md` for the endpoint table and steps.

Automation endpoints (header `X-Automation-Secret`):
- `GET /api/automation/daily-summary?date=YYYY-MM-DD&send=1`
- `GET /api/automation/missing-punches?type=in|out&send=1`
- `GET /api/automation/trial-expiry?days=3&send=1`
- `GET /api/automation/pending-leaves?hours=24&send=1`

API routes live in `field-attendance-payroll-admin/api/` and run as Vercel functions. The Express server in `server/` and Socket.io are not part of the Vercel deployment.

New auth routes: `POST /api/auth/change-password`, `GET/PUT /api/auth/profile`, `POST /api/auth/password/forgot`, `POST /api/auth/password/reset` (6-digit OTP, email only), and `GET/POST /api/unsubscribe` (one-click email opt-out). New employees get a temporary password from the admin and must change it on first app login.

The Android APK (`public/downloads/vefixx-employee.apk`, 123 MB) is too large for GitHub, so it is not in the repo. Upload it as a GitHub Release asset or host it elsewhere, then point the landing download link to that URL.
