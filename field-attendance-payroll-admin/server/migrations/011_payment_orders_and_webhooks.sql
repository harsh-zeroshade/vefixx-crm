-- Subscription payment orders for the YouPI-PG UPI gateway + webhook deduplication.
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS payment_orders (
  id                    SERIAL PRIMARY KEY,
  company_id            INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plan_id               INTEGER REFERENCES subscription_plans(id) ON DELETE SET NULL,
  order_id              TEXT NOT NULL UNIQUE,
  amount                NUMERIC(12,2) NOT NULL,
  amount_paise          BIGINT NOT NULL,
  currency              TEXT NOT NULL DEFAULT 'INR',
  months                INTEGER NOT NULL DEFAULT 1,
  employee_count        INTEGER NOT NULL DEFAULT 1,
  status                TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','awaiting_reconciliation','paid','failed','expired','cancelled','manual_review')),
  payment_id            TEXT,
  checkout_url          TEXT,
  utr                   TEXT,
  method                TEXT,
  settlement_state      TEXT,
  paid_at               TIMESTAMPTZ,
  created_by            INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payment_orders_company_idx ON payment_orders (company_id, created_at DESC);
ALTER TABLE payment_orders ENABLE ROW LEVEL SECURITY;

-- Every webhook delivery is stored once (by gateway delivery id) so retries are idempotent.
CREATE TABLE IF NOT EXISTS payment_webhook_events (
  delivery_id  TEXT PRIMARY KEY,
  order_id     TEXT,
  event        TEXT,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE payment_webhook_events ENABLE ROW LEVEL SECURITY;
