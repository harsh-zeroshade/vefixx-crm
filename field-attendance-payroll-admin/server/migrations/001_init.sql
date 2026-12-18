-- GeoPulse — Phase 1 schema: users, geofence_sites, attendance_logs, location_pings (+ geofence_alerts audit)

CREATE TABLE IF NOT EXISTS geofence_sites (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  allowed_radius_meters INTEGER NOT NULL DEFAULT 150 CHECK (allowed_radius_meters BETWEEN 50 AND 500),
  standard_shift_hours NUMERIC(5,2) NOT NULL DEFAULT 8,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'EMPLOYEE' CHECK (role IN ('ADMIN', 'EMPLOYEE')),
  phone TEXT,
  employee_code TEXT,
  site_id INTEGER REFERENCES geofence_sites(id) ON DELETE SET NULL,
  monthly_base_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  standard_shift_hours NUMERIC(5,2) NOT NULL DEFAULT 8,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_site_idx ON users (site_id);

CREATE TABLE IF NOT EXISTS attendance_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id INTEGER REFERENCES geofence_sites(id) ON DELETE SET NULL,
  work_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'PUNCHED_IN' CHECK (status IN ('PUNCHED_IN', 'COMPLETED')),
  punch_in_time TIMESTAMPTZ NOT NULL,
  punch_in_lat DOUBLE PRECISION,
  punch_in_lng DOUBLE PRECISION,
  punch_in_distance_meters DOUBLE PRECISION,
  punch_in_accuracy DOUBLE PRECISION,
  punch_in_selfie_url TEXT,
  punch_out_time TIMESTAMPTZ,
  punch_out_lat DOUBLE PRECISION,
  punch_out_lng DOUBLE PRECISION,
  punch_out_distance_meters DOUBLE PRECISION,
  punch_out_accuracy DOUBLE PRECISION,
  punch_out_selfie_url TEXT,
  break_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
  net_working_hours NUMERIC(8,3),
  hourly_rate NUMERIC(12,4),
  daily_earned_salary NUMERIC(12,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Hard guarantee: one active punch-in per employee (no double punch-in without punch-out)
CREATE UNIQUE INDEX IF NOT EXISTS attendance_logs_one_active_shift ON attendance_logs (user_id) WHERE status = 'PUNCHED_IN';
CREATE INDEX IF NOT EXISTS attendance_logs_user_date_idx ON attendance_logs (user_id, work_date);
CREATE INDEX IF NOT EXISTS attendance_logs_work_date_idx ON attendance_logs (work_date);

CREATE TABLE IF NOT EXISTS location_pings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_log_id INTEGER REFERENCES attendance_logs(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  battery INTEGER,
  accuracy DOUBLE PRECISION,
  is_mocked BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS location_pings_log_time_idx ON location_pings (attendance_log_id, recorded_at);

CREATE TABLE IF NOT EXISTS geofence_alerts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  site_id INTEGER REFERENCES geofence_sites(id) ON DELETE SET NULL,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  distance_meters DOUBLE PRECISION,
  allowed_radius INTEGER,
  reason TEXT NOT NULL,
  gps_accuracy DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS geofence_alerts_created_idx ON geofence_alerts (created_at DESC);
