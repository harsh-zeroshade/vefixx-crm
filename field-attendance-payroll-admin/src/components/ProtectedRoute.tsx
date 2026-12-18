import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Spinner } from './ui';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-[#8AA3C0]">
        <Spinner className="h-6 w-6 text-[#3B82F6]" />
        <span className="text-sm">Restoring your session…</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (user.role !== 'ADMIN') {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="panel max-w-md p-8 text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-[#F87171]/10 text-[#F87171]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-semibold text-[#F0F5FF]">Admin access required</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#8AA3C0]">
            You are signed in as a field employee. This console is restricted to Boss / HR administrators.
          </p>
          <button className="btn btn-ghost mt-6 w-full" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
