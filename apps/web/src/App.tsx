/**
 * Main App component with React Router setup.
 */

import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth, ToastProvider, useToast } from "./hooks";
import { ToastStack } from "./components/ui";
import { LoginPage, TwoFactorPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage } from "./pages/auth";
import { DashboardRouter } from "./pages/dashboard/index.tsx";
import { CoursePlayerPage } from "./pages/courses";
import { LiveClassPage } from "./pages/live";
import { NotificationPrefsPage } from "./pages/notifications";
import { FeedPage } from "./pages/social/FeedPage";
import { TutorApplicationPage } from "./pages/tutor/TutorApplicationPage";
import { LandingPage } from "./pages/landing/LandingPage";
import type { Role } from "@al/shared";

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
    },
  },
});

/**
 * Protected route component that checks auth status and role requirements.
 */
interface ProtectedRouteProps {
  children?: React.ReactNode;
  roles?: Role[];
}

function ProtectedRoute({ children, roles }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, hasAnyRole } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <div className="text-text-muted">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !hasAnyRole(roles)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <div className="text-center">
          <h1 className="text-heading-lg font-bold text-danger mb-2">403 Forbidden</h1>
          <p className="text-text-muted">You don't have permission to access this page.</p>
        </div>
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
}

/**
 * Public route - redirects to `fallback` if already authenticated (default /dashboard).
 */
function PublicRoute({ children, fallback = "/login" }: { children: React.ReactNode; fallback?: string }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <div className="text-text-muted">Loading...</div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}

/**
 * App content with providers.
 */
function AppContent() {
  const { toasts, removeToast } = useToast();

  return (
    <>
      <BrowserRouter>
        <Routes>
          {/* Public routes */}
          <Route
            path="/login"
            element={
              <PublicRoute fallback="/dashboard">
                <LoginPage />
              </PublicRoute>
            }
          />
          <Route
            path="/verify-2fa"
            element={
              <PublicRoute fallback="/dashboard">
                <TwoFactorPage />
              </PublicRoute>
            }
          />
          {/* Password reset routes are open regardless of auth state so email
              links work even when a session is still present in sessionStorage */}
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardRouter />} />
            <Route path="/courses/:id" element={<CoursePlayerPage />} />
            <Route path="/courses/:courseId/lessons/:lessonId" element={<CoursePlayerPage />} />
            <Route path="/live/:sessionId" element={<LiveClassPage />} />
            <Route path="/notifications/prefs" element={<NotificationPrefsPage />} />
            <Route path="/feed" element={<FeedPage />} />
          </Route>

          {/* Tutor-only routes */}
          <Route element={<ProtectedRoute roles={["TUTOR"]} />}>
            <Route path="/tutor/apply" element={<TutorApplicationPage />} />
          </Route>

          {/* Admin-only routes */}
          <Route element={<ProtectedRoute roles={["ADMIN"]} />}>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/users" element={<DashboardRouter />} />
          </Route>

          {/* Root: landing for guests, dashboard for signed-in users */}
          <Route
            path="/"
            element={
              <PublicRoute fallback="/dashboard">
                <LandingPage />
              </PublicRoute>
            }
          />

          {/* 404 */}
          <Route
            path="*"
            element={
              <div className="min-h-screen flex items-center justify-center bg-bg">
                <div className="text-center">
                  <h1 className="text-heading-lg font-bold text-text mb-2">404</h1>
                  <p className="text-text-muted">Page not found</p>
                </div>
              </div>
            }
          />
        </Routes>
      </BrowserRouter>
      <ToastStack toasts={toasts} onRemove={removeToast} />
    </>
  );
}

/**
 * Main App component.
 */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
