import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';

// Route-level code splitting keeps the first load small.
const LandingPage  = lazy(() => import('./pages/LandingPage'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsConditions = lazy(() => import('./pages/TermsConditions'));
const Login        = lazy(() => import('./pages/Login'));
const Register     = lazy(() => import('./pages/Register'));
const SuperAdmin   = lazy(() => import('./pages/SuperAdmin'));
const Dashboard    = lazy(() => import('./pages/Dashboard'));
const Employees    = lazy(() => import('./pages/Employees'));
const Sites        = lazy(() => import('./pages/Sites'));
const Tracking     = lazy(() => import('./pages/Tracking'));
const Attendance   = lazy(() => import('./pages/Attendance'));
const Leave        = lazy(() => import('./pages/Leave'));
const Projects     = lazy(() => import('./pages/Projects'));
const DailyTasks   = lazy(() => import('./pages/DailyTasks'));
const Payroll      = lazy(() => import('./pages/Payroll'));

/**
 * Full-screen loading splash shown while AuthContext restores the JWT session.
 * Prevents the blank flash on hard-refresh.
 */
function GlobalLoader() {
  return (
    <div
      style={{
        position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 16,
        background: '#060D1A', zIndex: 9999,
      }}
    >
      {/* SERA logo mark */}
      <svg viewBox="0 0 32 32" style={{ width: 48, height: 48 }} fill="none">
        <circle cx="16" cy="16" r="11" fill="none" stroke="#3B82F6" strokeOpacity=".3" strokeWidth="1.5"/>
        <circle cx="16" cy="16" r="6"  fill="none" stroke="#3B82F6" strokeOpacity=".6" strokeWidth="1.5"/>
        <path d="M16 16 L25 9 A11 11 0 0 1 26.5 16 Z" fill="#3B82F6" fillOpacity=".3"/>
        <circle cx="16" cy="16" r="2.5" fill="#3B82F6"/>
        <circle cx="22" cy="11" r="1.6" fill="#38BDF8"/>
      </svg>
      <span style={{ fontSize: 12, color: '#8AA3C0', letterSpacing: '0.14em', fontWeight: 700 }}>SERA</span>
      <span style={{ fontSize: 10, color: '#546A85', letterSpacing: '0.08em', marginTop: -10 }}>Shift Entry Record Account · by Vefixx</span>
    </div>
  );
}

/** Skeleton shown only while a lazy route chunk is downloaded. */
function RouteFallback() {
  return (
    <div style={{ background: '#060D1A', minHeight: '100dvh' }}>
      <div className="mx-auto w-full max-w-[1480px] px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading page">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton mt-3 h-8 w-56 max-w-full" />
        <div className="skeleton mt-3 h-3 w-80 max-w-full" />
        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="panel p-5">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton mt-4 h-9 w-28" />
              <div className="skeleton mt-4 h-3 w-32" />
            </div>
          ))}
        </div>
        <div className="panel mt-5 space-y-3 p-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-10 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Smart catch-all: if the user is authenticated send them to /dashboard,
 * otherwise send to /login. Never sends a logged-in user to the landing page.
 */
function CatchAll() {
  const { user, loading } = useAuth();
  if (loading) return <GlobalLoader />;
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  const { loading } = useAuth();

  // Show full-screen loader while auth state is being restored from storage.
  // This prevents the brief blank screen on hard-refresh.
  if (loading) return <GlobalLoader />;

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* ── Public ── */}
        <Route path="/"            element={<LandingPage />} />
        <Route path="/crm"         element={<LandingPage />} />
        <Route path="/login"       element={<Login />} />
        <Route path="/register"    element={<Register />} />
        <Route path="/privacy"     element={<PrivacyPolicy />} />
        <Route path="/terms"       element={<TermsConditions />} />
        <Route path="/super-admin" element={<SuperAdmin />} />

        {/* ── Protected admin dashboard ── */}
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard"   element={<Dashboard />} />
          <Route path="/sites"       element={<Sites />} />
          <Route path="/tracking"    element={<Tracking />} />
          <Route path="/attendance"  element={<Attendance />} />
          <Route path="/leave"       element={<Leave />} />
          <Route path="/projects"    element={<Projects />} />
          <Route path="/daily-tasks" element={<DailyTasks />} />
          <Route path="/payroll"     element={<Payroll />} />
          <Route path="/employees"   element={<Employees />} />
        </Route>

        {/* ── Catch-all: smart redirect based on auth state ── */}
        <Route path="*" element={<CatchAll />} />
      </Routes>
    </Suspense>
  );
}
