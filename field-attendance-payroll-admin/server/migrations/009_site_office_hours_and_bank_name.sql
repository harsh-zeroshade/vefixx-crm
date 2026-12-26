-- Per-site office hours (IST, 24-hour 'HH:MM' text)
ALTER TABLE geofence_sites ADD COLUMN IF NOT EXISTS shift_start_time TEXT NOT NULL DEFAULT '10:00';
ALTER TABLE geofence_sites ADD COLUMN IF NOT EXISTS late_after_time TEXT NOT NULL DEFAULT '10:20';
ALTER TABLE geofence_sites ADD COLUMN IF NOT EXISTS lunch_start_time TEXT NOT NULL DEFAULT '13:45';
ALTER TABLE geofence_sites ADD COLUMN IF NOT EXISTS lunch_end_time TEXT NOT NULL DEFAULT '14:30';
ALTER TABLE geofence_sites ADD COLUMN IF NOT EXISTS shift_end_time TEXT NOT NULL DEFAULT '19:00';
ALTER TABLE geofence_sites ADD COLUMN IF NOT EXISTS overtime_after_time TEXT NOT NULL DEFAULT '19:30';

-- Bank details: account holder full name replaces PAN number
ALTER TABLE users ADD COLUMN IF NOT EXISTS bank_account_name TEXT;
