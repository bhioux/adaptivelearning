/**
 * Main layout with header - brand, navigation, user menu, theme toggle.
 * Follows ui-prototype/shell.js patterns.
 */

import { useState, forwardRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "../lib/utils";
import { useAuth } from "../hooks/useAuth";
import { Badge } from "../components/ui";
import {
  Bars3Icon,
  XMarkIcon,
  ArrowRightOnRectangleIcon,
  UserCircleIcon,
  BookOpenIcon,
  VideoCameraIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";

export interface MainLayoutProps {
  children: React.ReactNode;
  sidebar?: React.ReactNode;
}

export const MainLayout = forwardRef<HTMLDivElement, MainLayoutProps>(
  ({ children, sidebar }, ref) => {
    const { user, logout } = useAuth();
    const location = useLocation();
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    const navLinks = [
      { to: "/dashboard", label: "Dashboard", Icon: Squares2X2Icon },
      { to: "/courses", label: "Courses", Icon: BookOpenIcon },
      { to: "/live", label: "Live Classes", Icon: VideoCameraIcon },
    ];

    return (
      <div ref={ref} className="min-h-screen bg-bg flex flex-col">
        {/* Header */}
        <header className="sticky top-0 z-30 h-16 px-6 bg-surface border-b border-border flex items-center gap-5">
          {/* Brand */}
          <Link to="/dashboard" className="flex items-center gap-2 font-semibold text-heading-md text-text shrink-0">
            <span className="inline-block w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary relative">
              <span className="absolute inset-1.5 rounded-full bg-bg opacity-90" />
            </span>
            <span className="hidden sm:inline">Adaptive Learning</span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "flex items-center gap-1.5 px-4 py-2 font-semibold text-body-sm rounded-md whitespace-nowrap transition-colors",
                  "hover:text-text",
                  location.pathname.startsWith(link.to)
                    ? "text-text border-b-2 border-primary"
                    : "text-text-muted"
                )}
              >
                <link.Icon className="w-4 h-4" />
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Spacer */}
          <div className="flex-1" />

          {/* Header Actions */}
          <div className="flex items-center gap-2">
            {user && (
              <>
                <Badge
                  variant={user.role.toLowerCase() as "student" | "tutor" | "parent" | "admin"}
                  className="hidden sm:inline-flex"
                >
                  {user.role}
                </Badge>
                <div className="relative group">
                  <button
                    className="flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-surface-2 transition-colors"
                    aria-label="User menu"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#a77a2c] to-[#c93b25] flex items-center justify-center text-white text-caption font-semibold">
                      {user.email[0].toUpperCase()}
                    </div>
                    <span className="hidden sm:block text-body-sm text-text-muted">
                      {user.displayName || user.email}
                    </span>
                  </button>
                  {/* Dropdown */}
                  <div className="absolute right-0 top-full mt-1 w-48 py-1 bg-surface rounded-lg shadow-lg border border-border-subtle opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                    <Link
                      to="/profile"
                      className="flex items-center gap-2 px-4 py-2 text-body-sm text-text-muted hover:bg-surface-2 hover:text-text"
                    >
                      <UserCircleIcon className="w-4 h-4" />
                      Profile
                    </Link>
                    <button
                      onClick={logout}
                      className="flex items-center gap-2 w-full text-left px-4 py-2 text-body-sm text-danger hover:bg-surface-2"
                    >
                      <ArrowRightOnRectangleIcon className="w-4 h-4" />
                      Log out
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Mobile hamburger */}
            <button
              className="md:hidden flex items-center justify-center w-10 h-10 rounded-md text-text-muted hover:bg-surface-2"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label="Toggle navigation"
            >
              {mobileNavOpen
                ? <XMarkIcon className="w-6 h-6" />
                : <Bars3Icon className="w-6 h-6" />
              }
            </button>
          </div>
        </header>

        {/* Mobile Navigation */}
        {mobileNavOpen && (
          <nav className="md:hidden fixed top-16 right-0 w-60 py-3 px-3 bg-surface border border-border border-t-0 border-r-0 rounded-bl-lg shadow-lg z-25">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "block px-4 py-3 font-semibold text-body-sm rounded-md",
                  location.pathname.startsWith(link.to)
                    ? "text-text bg-surface-2"
                    : "text-text-muted"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}

        {/* Main content area */}
        <div className="flex-1 flex">
          {sidebar && (
            <aside className="hidden lg:block w-64 border-r border-border-subtle bg-surface p-4">
              {sidebar}
            </aside>
          )}
          <main className="flex-1 p-6">
            {children}
          </main>
        </div>

        {/* Footer */}
        <footer className="mt-16 px-6 py-6 border-t border-border-subtle text-text-dim text-body-sm flex flex-wrap justify-between items-center gap-4">
          <span>© {new Date().getFullYear()} Adaptive Learning Platform</span>
          <div className="flex gap-5 flex-wrap">
            <a href="#" className="text-text-muted font-medium hover:text-primary">Privacy</a>
            <a href="#" className="text-text-muted font-medium hover:text-primary">Terms</a>
            <a href="#" className="text-text-muted font-medium hover:text-primary">Help</a>
          </div>
        </footer>
      </div>
    );
  }
);

MainLayout.displayName = "MainLayout";
