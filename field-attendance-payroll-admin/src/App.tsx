import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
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
const Profile      = lazy(() => import('./pages/Profile'));
const Billing      = lazy(() => import('./pages/Billing'));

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
      <img src="/images/vefixx-logo.png" alt="Vefixx" style={{ height: 72, width: 'auto', objectFit: 'contain' }} />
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

// GIGW quick tip: every page needs a unique title for screen readers and search engines.
const DEFAULT_TITLE = 'Vefixx HRMS — Geofenced Attendance, Live Tracking & Payroll for Field Teams';
const PAGE_TITLES: Record<string, string> = {
  '/': DEFAULT_TITLE,
  '/hrms': DEFAULT_TITLE,
  '/login': 'Sign in — Vefixx HRMS',
  '/register': 'Create your company account — Vefixx HRMS',
  '/privacy': 'Privacy Policy — Vefixx',
  '/terms': 'Terms & Conditions — Vefixx',
  '/super-admin': 'Super Admin — Vefixx HRMS',
  '/dashboard': 'Overview — Vefixx HRMS',
  '/sites': 'Geofence Sites — Vefixx HRMS',
  '/tracking': 'Live Tracking — Vefixx HRMS',
  '/attendance': 'Attendance — Vefixx HRMS',
  '/leave': 'Leave Management — Vefixx HRMS',
  '/projects': 'Projects — Vefixx HRMS',
  '/daily-tasks': 'Daily Tasks — Vefixx HRMS',
  '/payroll': 'Payroll — Vefixx HRMS',
  '/employees': 'Employees — Vefixx HRMS',
  '/profile': 'Profile & Security — Vefixx HRMS',
  '/billing': 'Billing & Plan — Vefixx HRMS',
};

export default function App() {
  const { loading } = useAuth();
  const location = useLocation();

  useEffect(() => {
    document.title = PAGE_TITLES[location.pathname] ?? DEFAULT_TITLE;
  }, [location.pathname]);

  // Show full-screen loader while auth state is being restored from storage.
  // This prevents the brief blank screen on hard-refresh.
  if (loading) return <GlobalLoader />;

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* ── Public ── */}
        <Route path="/"            element={<LandingPage />} />
        <Route path="/hrms"        element={<LandingPage />} />
        <Route path="/crm"         element={<Navigate to="/hrms" replace />} />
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
          <Route path="/profile"     element={<Profile />} />
          <Route path="/billing"     element={<Billing />} />
        </Route>

        {/* ── Catch-all: smart redirect based on auth state ── */}
        <Route path="*" element={<CatchAll />} />
      </Routes>
      </Suspense>
    </>
  );
}
