-- ============================================================
-- VeFixx SaaS Platform — Multi-tenant schema
-- Migration 002: Companies, Subscriptions, Leave, Payslips
-- ============================================================

-- ── Plans ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS subscription_plans (
  id               SERIAL PRIMARY KEY,
  slug             TEXT NOT NULL UNIQUE,       -- 'starter' | 'growth' | 'pro'
  name             TEXT NOT NULL,
  price_per_employee_per_month NUMERIC(10,2) NOT NULL DEFAULT 0,
  max_employees    INTEGER NOT NULL DEFAULT 25,
  features         JSONB NOT NULL DEFAULT '[]',
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO subscription_plans (slug, name, price_per_employee_per_month, max_employees, features) VALUES
  ('starter', 'Starter', 0,  25,  '["attendance","basic_reports","mobile_app"]'),
  ('growth',  'Growth',  15, 200, '["attendance","payroll","gps_tracking","leave_management","advanced_reports","mobile_app"]'),
  ('pro',     'Pro',     30, 9999,'["attendance","payroll","gps_tracking","leave_management","advanced_reports","mobile_app","custom_branding","priority_support","api_access"]')
ON CONFLICT (slug) DO NOTHING;

-- ── Companies (tenants) ────────────────────────────────────
CREATE TABLE IF NOT EXISTS companies (
  id               SERIAL PRIMARY KEY,
  name             TEXT NOT NULL,
  slug             TEXT NOT NULL UNIQUE,       -- used in URLs e.g. vefixx.in/c/acmecorp
  email            TEXT NOT NULL UNIQUE,       -- company admin login email
  password_hash    TEXT NOT NULL,
  phone            TEXT,
  address          TEXT,
  logo_url         TEXT,
  industry         TEXT,
  plan_id          INTEGER REFERENCES subscription_plans(id) ON DELETE SET NULL,
  plan_expires_at  TIMESTAMPTZ,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  trial_ends_at    TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '14 days'),
  employee_count   INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS companies_email_idx ON companies (email);
CREATE INDEX IF NOT EXISTS companies_slug_idx  ON companies (slug);

-- ── Super Admin ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS super_admins (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Company billing / invoice log ─────────────────────────
CREATE TABLE IF NOT EXISTS billing_invoices (
  id              SERIAL PRIMARY KEY,
  company_id      INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plan_id         INTEGER REFERENCES subscription_plans(id),
  amount          NUMERIC(12,2) NOT NULL,
  employee_count  INTEGER NOT NULL,
  billing_month   DATE NOT NULL,              -- first day of billed month
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed','waived')),
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS billing_company_idx ON billing_invoices (company_id, billing_month DESC);

-- ── Add company_id FK to users ─────────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS users_company_idx ON users (company_id);

-- ── Add company_id FK to geofence_sites ───────────────────
ALTER TABLE geofence_sites ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS sites_company_idx ON geofence_sites (company_id);

-- ── Add company_id FK to attendance_logs ──────────────────
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;

-- ── Add company_id FK to geofence_alerts ─────────────────
ALTER TABLE geofence_alerts ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE;

-- ── Leave management ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS leave_types (
  id          SERIAL PRIMARY KEY,
  company_id  INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,                   -- 'Casual Leave', 'Sick Leave', 'Earned Leave'
  code        TEXT NOT NULL,                   -- 'CL', 'SL', 'EL'
  max_days_per_year INTEGER NOT NULL DEFAULT 12,
  is_paid     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, code)
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id              SERIAL PRIMARY KEY,
  company_id      INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type_id   INTEGER NOT NULL REFERENCES leave_types(id),
  from_date       DATE NOT NULL,
  to_date         DATE NOT NULL,
  total_days      NUMERIC(5,1) NOT NULL,
  reason          TEXT,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  reviewed_by     INTEGER REFERENCES users(id),
  reviewed_at     TIMESTAMPTZ,
  review_note     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS leave_user_idx    ON leave_requests (user_id, from_date DESC);
CREATE INDEX IF NOT EXISTS leave_company_idx ON leave_requests (company_id, from_date DESC);

-- Leave balance tracker per year
CREATE TABLE IF NOT EXISTS leave_balances (
  id            SERIAL PRIMARY KEY,
  company_id    INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type_id INTEGER NOT NULL REFERENCES leave_types(id),
  year          SMALLINT NOT NULL,
  allocated     NUMERIC(5,1) NOT NULL DEFAULT 0,
  used          NUMERIC(5,1) NOT NULL DEFAULT 0,
  UNIQUE (user_id, leave_type_id, year)
);

-- ── Payslips ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payslips (
  id                  SERIAL PRIMARY KEY,
  company_id          INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month               DATE NOT NULL,          -- first day of salary month
  days_worked         NUMERIC(5,1) NOT NULL DEFAULT 0,
  working_days        SMALLINT NOT NULL DEFAULT 26,
  gross_salary        NUMERIC(12,2) NOT NULL DEFAULT 0,
  basic_salary        NUMERIC(12,2) NOT NULL DEFAULT 0,
  hra                 NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_allowances    NUMERIC(12,2) NOT NULL DEFAULT 0,
  pf_employee         NUMERIC(12,2) NOT NULL DEFAULT 0,  -- 12% of basic
  pf_employer         NUMERIC(12,2) NOT NULL DEFAULT 0,  -- 12% of basic
  esi_employee        NUMERIC(12,2) NOT NULL DEFAULT 0,  -- 0.75% if gross ≤ 21000
  esi_employer        NUMERIC(12,2) NOT NULL DEFAULT 0,  -- 3.25% if gross ≤ 21000
  professional_tax    NUMERIC(12,2) NOT NULL DEFAULT 0,
  tds                 NUMERIC(12,2) NOT NULL DEFAULT 0,
  other_deductions    NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_deductions    NUMERIC(12,2) NOT NULL DEFAULT 0,
  net_salary          NUMERIC(12,2) NOT NULL DEFAULT 0,
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','paid')),
  paid_at             TIMESTAMPTZ,
  generated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, month)
);
CREATE INDEX IF NOT EXISTS payslips_company_month_idx ON payslips (company_id, month DESC);

-- ── Departments ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS departments (
  id         SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, name)
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS designation TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS date_of_joining DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pan_number TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS aadhaar_last4 TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_account TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_ifsc TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pf_number TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS esi_number TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- ── Holidays ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS holidays (
  id          SERIAL PRIMARY KEY,
  company_id  INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  date        DATE NOT NULL,
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (company_id, date, name)
);

-- ── Shift templates ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS shift_templates (
  id              SERIAL PRIMARY KEY,
  company_id      INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  break_minutes   INTEGER NOT NULL DEFAULT 60,
  weekly_off_days INTEGER[] NOT NULL DEFAULT '{0,6}',  -- 0=Sun, 6=Sat
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
