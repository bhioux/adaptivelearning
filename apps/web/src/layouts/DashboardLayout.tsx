/**
 * Dashboard layout - MainLayout with sidebar navigation based on user role.
 */

import { forwardRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "../lib/utils";
import { useAuth } from "../hooks/useAuth";
import { MainLayout } from "./MainLayout";
import { useApiQuery } from "../hooks/useApi";

export interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout = forwardRef<HTMLDivElement, DashboardLayoutProps>(
  ({ children }, ref) => {
    const { user } = useAuth();
    const location = useLocation();

    const notificationsQuery = useApiQuery<{ unread: number }>(
      ["notifications-unread"],
      "/api/v1/notifications",
    );
    const unreadCount = notificationsQuery.data?.unread ?? 0;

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

    const inboxNavItem = { to: "/notifications/prefs", label: "Notifications", icon: "bell" };

    let navItems = commonNav;
    if (user?.role === "STUDENT") navItems = studentNav;
    else if (user?.role === "TUTOR") navItems = tutorNav;
    else if (user?.role === "PARENT") navItems = parentNav;
    else if (user?.role === "ADMIN") navItems = adminNav;

    const allNavItems = [...navItems, inboxNavItem];

    const sidebar = (
      <nav className="flex flex-col gap-1">
        {allNavItems.map((item) => (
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
            <span className="flex-1">{item.label}</span>
            {item.to === "/notifications/prefs" && unreadCount > 0 && (
              <span className="ml-auto inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-danger text-white text-caption font-bold">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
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
