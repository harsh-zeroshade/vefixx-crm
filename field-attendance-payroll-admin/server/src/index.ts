import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { pool } from './db.js';
import { authRouter } from './routes/auth.js';
import { emailVerificationRouter } from './routes/emailVerification.js';
import { employeeRouter } from './routes/employee.js';
import { attendanceRouter } from './routes/attendance.js';
import { locationsRouter } from './routes/locations.js';
import { adminRouter } from './routes/admin.js';
import { companyRouter } from './routes/company.js';
import { leaveRouter } from './routes/leave.js';
import { payslipRouter } from './routes/payslip.js';
import { superAdminRouter } from './routes/superadmin.js';
import { landingRouter } from './routes/landing.js';
import { attachSocketServer } from './sockets/index.js';

const app = express();
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '8mb' }));

fs.mkdirSync(path.resolve(config.uploadDir, 'selfies'), { recursive: true });
app.use('/uploads', express.static(path.resolve(config.uploadDir)));
// Landing page links to /downloads/vefixx-employee.apk.
// Vite serves admin/public/downloads; this route serves the same folder
// whether the API is started from server/ or the admin project root.
const downloadsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'downloads');
fs.mkdirSync(downloadsDir, { recursive: true });
app.use(
  '/downloads',
  express.static(downloadsDir, {
    setHeaders(res, filePath) {
      if (filePath.toLowerCase().endsWith('.apk')) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="VeFixx-Employee.apk"');
      }
    },
  }),
);

// Both /health and /api/health are supported (mobile app calls /api/health)
const healthHandler = (_req: Request, res: Response) => {
  res.json({ ok: true, success: true, service: 'vefixx-backend', time: new Date().toISOString() });
};
app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

// Landing public endpoints MUST be mounted BEFORE auth-protected routes
// to prevent /api/sites, /api/payroll etc. from hitting admin routers
app.use('/api/landing', landingRouter);   // GET /api/landing → landingRouter GET /

app.use('/api/auth/email', emailVerificationRouter);
app.use('/api/auth', authRouter);
app.use('/api/employee', employeeRouter);
app.use('/api/attendance', attendanceRouter);
app.use('/api/locations', locationsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/company', companyRouter);
app.use('/api/leave', leaveRouter);
app.use('/api/payroll', payslipRouter);
app.use('/api/super', superAdminRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'NOT_FOUND' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[error]', err);
  const message = err instanceof Error ? err.message : 'Unexpected error';
  res.status(500).json({ error: 'INTERNAL_ERROR', message });
});

const server = http.createServer(app);
attachSocketServer(server);

server.listen(config.port, () => {
  console.log(`VeFixx backend listening on http://localhost:${config.port}`);
  console.log(`Socket.io ready (JWT auth via handshake.auth.token) · uploads at ${config.publicBaseUrl}/uploads`);
});

async function shutdown() {
  await pool.end();
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
