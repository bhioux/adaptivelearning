/**
 * Dashboard layout - MainLayout with sidebar navigation based on user role.
 */

import { forwardRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "../lib/utils";
import { useAuth } from "../hooks/useAuth";
import { MainLayout } from "./MainLayout";

export interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout = forwardRef<HTMLDivElement, DashboardLayoutProps>(
  ({ children }, ref) => {
    const { user } = useAuth();
    const location = useLocation();

    // Navigation items based on role
    const commonNav = [
      { to: "/dashboard", label: "Overview", icon: "home" },
      { to: "/courses", label: "My Courses", icon: "book" },
      { to: "/live", label: "Live Classes", icon: "video" },
    ];

    const studentNav = [
      ...commonNav,
      { to: "/progress", label: "My Progress", icon: "chart" },
    ];

    const tutorNav = [
      ...commonNav,
      { to: "/students", label: "My Students", icon: "users" },
      { to: "/schedule", label: "Schedule", icon: "calendar" },
    ];

    const parentNav = [
      { to: "/dashboard", label: "Overview", icon: "home" },
      { to: "/children", label: "My Children", icon: "users" },
      { to: "/sneak-peek", label: "Sneak Peek", icon: "eye" },
    ];

    const adminNav = [
      { to: "/dashboard", label: "Overview", icon: "home" },
      { to: "/users", label: "Users", icon: "users" },
      { to: "/courses", label: "Courses", icon: "book" },
      { to: "/classes", label: "Classes", icon: "school" },
      { to: "/reports", label: "Reports", icon: "chart" },
    ];

    let navItems = commonNav;
    if (user?.role === "STUDENT") navItems = studentNav;
    else if (user?.role === "TUTOR") navItems = tutorNav;
    else if (user?.role === "PARENT") navItems = parentNav;
    else if (user?.role === "ADMIN") navItems = adminNav;

    const sidebar = (
      <nav className="flex flex-col gap-1">
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              "flex items-center gap-3 px-4 py-2.5 rounded-md text-body-sm font-medium transition-colors",
              location.pathname === item.to || (item.to !== "/dashboard" && location.pathname.startsWith(item.to))
                ? "bg-surface-2 text-text"
                : "text-text-muted hover:text-text hover:bg-surface-2"
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    );

    return (
      <MainLayout ref={ref} sidebar={sidebar}>
        {children}
      </MainLayout>
    );
  }
);

DashboardLayout.displayName = "DashboardLayout";
