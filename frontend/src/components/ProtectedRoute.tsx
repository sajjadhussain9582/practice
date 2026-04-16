import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../context/useAuth';

function RouteLoading() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="flex items-center gap-3 text-slate-500">
        <div className="w-4 h-4 rounded-full border-2 border-teal-500 border-t-transparent animate-spin" />
        <span className="text-sm">Loading session...</span>
      </div>
    </div>
  );
}

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, authReady } = useAuth();
  if (!authReady) return <RouteLoading />;
  return session?.access_token ? <>{children}</> : <Navigate to="/login" replace />;
}
