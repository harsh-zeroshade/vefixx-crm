-- Office timing tracking columns
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS punch_in_late_minutes INTEGER DEFAULT 0;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS punch_out_overtime_minutes INTEGER DEFAULT 0;