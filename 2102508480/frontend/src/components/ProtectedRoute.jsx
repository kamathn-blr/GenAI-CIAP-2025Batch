import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { CardSkeleton } from './common/Skeleton';

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [slowWake, setSlowWake] = useState(false);

  useEffect(() => {
    if (!loading) {
      setSlowWake(false);
      return;
    }
    const timer = setTimeout(() => setSlowWake(true), 2500);
    return () => clearTimeout(timer);
  }, [loading]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7FC] dark:bg-[#15162B] p-8">
        <div className="max-w-4xl mx-auto mt-12 space-y-5">
          {slowWake && (
            <div className="card-surface px-4 py-3 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
              Waking up cloud server (free tier takes ~30–45s on first visit)...
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
