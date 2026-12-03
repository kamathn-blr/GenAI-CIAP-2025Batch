import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';

import Dashboard from './pages/Dashboard';
import Tasks from './pages/Tasks';
import Assignments from './pages/Assignments';
import StudyPlanner from './pages/StudyPlanner';
import AIAssistant from './pages/AIAssistant';
import CalendarPage from './pages/CalendarPage';
import Analytics from './pages/Analytics';
import SettingsPage from './pages/SettingsPage';
import Login from './pages/Login';
import Register from './pages/Register';
import AuthCallback from './pages/AuthCallback';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export default function App() {
  const { user } = useAuth();
  const location = useLocation();

  // If user arrives with a verification code, error, or access_token on any route other than /auth/callback,
  // forward them to /auth/callback so GoTrue/PKCE can process it.
  if (
    location.pathname !== '/auth/callback' &&
    (location.search.includes('code=') ||
      location.search.includes('error=') ||
      location.search.includes('error_description=') ||
      location.hash.includes('access_token=') ||
      location.hash.includes('error='))
  ) {
    return <Navigate to={`/auth/callback${location.search}${location.hash}`} replace />;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <Register />} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="assignments" element={<Assignments />} />
        <Route path="study-planner" element={<StudyPlanner />} />
        <Route path="ai-assistant" element={<AIAssistant />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
