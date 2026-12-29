-- Forced first-login password change, forgot-password OTP (app) and email opt-out.
-- Safe to run more than once.

-- New employees get a temporary password from the admin and must change it on first app login.
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

-- 6-digit codes for "Forgot password" in the employee app.
CREATE TABLE IF NOT EXISTS password_reset_codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE password_reset_codes ENABLE ROW LEVEL SECURITY;

-- Unsubscribe list for email (DPDP / bulk sender compliance).
CREATE TABLE IF NOT EXISTS email_unsubscribes (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE email_unsubscribes ENABLE ROW LEVEL SECURITY;
