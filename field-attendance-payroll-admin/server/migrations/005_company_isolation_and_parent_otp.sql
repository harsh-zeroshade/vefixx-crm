-- Company data isolation backfill + age / parent OTP consent for under-18 signups.

-- Age and parent consent fields
ALTER TABLE users ADD COLUMN IF NOT EXISTS age INTEGER;
ALTER TABLE users ADD COLUMN IF NOT EXISTS parent_phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS parent_verified BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS age INTEGER;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS parent_phone TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS parent_verified BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS phone_verifications (
  phone TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Legacy rows that were created before company_id was stored.
UPDATE geofence_sites SET company_id = 2 WHERE id = 1 AND company_id IS NULL AND EXISTS (SELECT 1 FROM companies WHERE id = 2);
UPDATE users SET company_id = 2 WHERE id = 3 AND company_id IS NULL;

-- Give TestCo its own site and assign its employee.
INSERT INTO geofence_sites (name, address, latitude, longitude, allowed_radius_meters, standard_shift_hours, is_active, company_id)
SELECT 'Vefixx Office', 'TestCo field site', 26.795793, 80.898831, 150, 8, TRUE, 4
WHERE EXISTS (SELECT 1 FROM companies WHERE id = 4)
  AND NOT EXISTS (SELECT 1 FROM geofence_sites WHERE company_id = 4);

UPDATE users
SET company_id = 4,
    site_id = (SELECT id FROM geofence_sites WHERE company_id = 4 ORDER BY id LIMIT 1)
WHERE email = 'emp1@test.com' AND company_id IS NULL;

UPDATE attendance_logs l
SET company_id = u.company_id
FROM users u
WHERE l.user_id = u.id AND l.company_id IS NULL AND u.company_id IS NOT NULL;

UPDATE geofence_alerts a
SET company_id = u.company_id
FROM users u
WHERE a.user_id = u.id AND a.company_id IS NULL AND u.company_id IS NOT NULL;

UPDATE leave_requests r
SET company_id = u.company_id
FROM users u
WHERE r.user_id = u.id AND u.company_id IS NOT NULL;
