import 'dotenv/config';

const port = Number(process.env.PORT || 4000);

export const config = {
  port,
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/geopulse',
  jwtSecret: process.env.JWT_SECRET || 'geopulse-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  maxGpsAccuracyMeters: 40,
  minRadiusMeters: 50,
  maxRadiusMeters: 500,
  resendApiKey: process.env.RESEND_API_KEY || '',
  mailFrom: process.env.EMAIL_FROM || '',
} as const;

if (config.resendApiKey && !config.mailFrom) {
  throw new Error('EMAIL_FROM environment variable is required when RESEND_API_KEY is set.');
}
