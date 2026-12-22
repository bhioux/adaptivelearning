/**
 * Auth layout - simple centered layout for authentication pages.
 */

import { type HTMLAttributes, forwardRef } from "react";
import { cn } from "../lib/utils";

export type AuthLayoutProps = HTMLAttributes<HTMLDivElement>;

export const AuthLayout = forwardRef<HTMLDivElement, AuthLayoutProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "min-h-screen flex items-center justify-center p-6 bg-bg",
          className
        )}
        {...props}
      >
        <div className="w-full max-w-md">
          {children}
        </div>
      </div>
    );
  }
);

AuthLayout.displayName = "AuthLayout";
