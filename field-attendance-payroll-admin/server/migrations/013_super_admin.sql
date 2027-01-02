-- Super admin account table + support for the 2:00 PM absent rule.
-- Run this in the Supabase SQL Editor if the super_admins table is missing.
-- The platform owner account (zeroshadetechnology@gmail.com) is created by the
-- application setup script; this migration only makes sure the schema exists.

CREATE TABLE IF NOT EXISTS public.super_admins (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lock the table down like every other public table (see 012_lock_down_rls.sql).
ALTER TABLE public.super_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.super_admins FROM anon, authenticated;
GRANT ALL ON TABLE public.super_admins TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.super_admins_id_seq TO service_role;

-- Faster attendance lookups for the daily dashboard and attendance page.
CREATE INDEX IF NOT EXISTS attendance_logs_company_date_idx ON public.attendance_logs (company_id, work_date);
CREATE INDEX IF NOT EXISTS location_pings_user_recorded_idx ON public.location_pings (user_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS payment_orders_company_created_idx ON public.payment_orders (company_id, created_at DESC);
