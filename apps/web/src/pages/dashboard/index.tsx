/**
 * Role-based dashboard router — renders the right dashboard for the user's role.
 */

import { Navigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { StudentDashboard } from "./StudentDashboard";
import { TutorDashboard } from "./TutorDashboard";
import { ParentDashboard } from "./ParentDashboard";
import { AdminDashboard } from "./AdminDashboard";

export function DashboardRouter() {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  switch (user.role) {
    case "STUDENT":
      return <StudentDashboard />;
    case "TUTOR":
      return <TutorDashboard />;
    case "PARENT":
      return <ParentDashboard />;
    case "ADMIN":
      return <AdminDashboard />;
    default:
      return <Navigate to="/login" replace />;
  }
}
