-- Face verification: each employee enrolls one reference face from the app.
-- Every punch-in / punch-out selfie must match that reference face.

ALTER TABLE users ADD COLUMN IF NOT EXISTS face_descriptor JSONB;
ALTER TABLE users ADD COLUMN IF NOT EXISTS face_photo_url TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS face_enrolled_at TIMESTAMPTZ;

ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS punch_in_face_verified BOOLEAN;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS punch_in_face_score DOUBLE PRECISION;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS punch_out_face_verified BOOLEAN;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS punch_out_face_score DOUBLE PRECISION;
