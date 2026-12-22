import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import LandingPage  from './pages/LandingPage';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsConditions from './pages/TermsConditions';
import Login        from './pages/Login';
import Register     from './pages/Register';
import SuperAdmin   from './pages/SuperAdmin';
import Dashboard    from './pages/Dashboard';
import Employees    from './pages/Employees';
import Sites        from './pages/Sites';
import Tracking     from './pages/Tracking';
import Attendance   from './pages/Attendance';
import Leave        from './pages/Leave';
import Projects     from './pages/Projects';
import DailyTasks   from './pages/DailyTasks';
import Payroll      from './pages/Payroll';
import { Spinner }  from './components/ui';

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
      {/* VeFixx logo mark */}
      <svg viewBox="0 0 32 32" style={{ width: 48, height: 48 }} fill="none">
        <circle cx="16" cy="16" r="11" fill="none" stroke="#3B82F6" strokeOpacity=".3" strokeWidth="1.5"/>
        <circle cx="16" cy="16" r="6"  fill="none" stroke="#3B82F6" strokeOpacity=".6" strokeWidth="1.5"/>
        <path d="M16 16 L25 9 A11 11 0 0 1 26.5 16 Z" fill="#3B82F6" fillOpacity=".3"/>
        <circle cx="16" cy="16" r="2.5" fill="#3B82F6"/>
        <circle cx="22" cy="11" r="1.6" fill="#38BDF8"/>
      </svg>
      <Spinner className="h-5 w-5 text-[#3B82F6]" />
      <span style={{ fontSize: 12, color: '#546A85', letterSpacing: '0.08em' }}>VeFixx</span>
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
    <Routes>
      {/* ── Public ── */}
      <Route path="/"            element={<LandingPage />} />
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
  );
}
