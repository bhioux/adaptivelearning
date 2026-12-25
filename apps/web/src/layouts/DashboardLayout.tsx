/**
 * Dashboard layout - MainLayout with sidebar navigation based on user role.
 */

import { forwardRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "../lib/utils";
import { useAuth } from "../hooks/useAuth";
import { MainLayout } from "./MainLayout";
import { useApiQuery } from "../hooks/useApi";
import {
  HomeIcon,
  BookOpenIcon,
  VideoCameraIcon,
  ChartBarIcon,
  UsersIcon,
  CalendarDaysIcon,
  EyeIcon,
  BellIcon,
} from "@heroicons/react/24/outline";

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
      { to: "/dashboard", label: "Overview", Icon: HomeIcon },
      { to: "/courses", label: "My Courses", Icon: BookOpenIcon },
      { to: "/live", label: "Live Classes", Icon: VideoCameraIcon },
    ];

    const studentNav = [
      ...commonNav,
      { to: "/progress", label: "My Progress", Icon: ChartBarIcon },
    ];

    const tutorNav = [
      ...commonNav,
      { to: "/students", label: "My Students", Icon: UsersIcon },
      { to: "/schedule", label: "Schedule", Icon: CalendarDaysIcon },
    ];

    const parentNav = [
      { to: "/dashboard", label: "Overview", Icon: HomeIcon },
      { to: "/children", label: "My Children", Icon: UsersIcon },
      { to: "/sneak-peek", label: "Sneak Peek", Icon: EyeIcon },
    ];

    const adminNav = [
      { to: "/dashboard", label: "Overview", Icon: HomeIcon },
      { to: "/users", label: "Users", Icon: UsersIcon },
      { to: "/courses", label: "Courses", Icon: BookOpenIcon },
      { to: "/classes", label: "Classes", Icon: ChartBarIcon },
      { to: "/reports", label: "Reports", Icon: ChartBarIcon },
    ];

    const inboxNavItem = { to: "/notifications/prefs", label: "Notifications", Icon: BellIcon };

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
            <item.Icon className="w-4 h-4 shrink-0" />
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
