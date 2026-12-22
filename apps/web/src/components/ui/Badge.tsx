import { type HTMLAttributes, forwardRef } from "react";
import { cn } from "../../lib/utils";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "student" | "tutor" | "parent" | "admin" | "success" | "warning" | "danger" | "neutral";
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(
          "inline-flex items-center gap-1 px-2 py-0.5 text-caption font-medium rounded-pill whitespace-nowrap border border-transparent",
          {
            "bg-surface-3 text-text-muted border-border": variant === "default",
            "text-[#13604e] bg-[rgba(40,167,69,0.12)] border-[rgba(40,167,69,0.26)]": variant === "student",
            "text-secondary bg-secondary-light": variant === "tutor",
            "text-action-dark bg-primary-bg border-[rgba(235,116,65,0.3)]": variant === "parent",
            "text-text-dim bg-surface-2 border-border": variant === "admin",
            "text-[#13604e] bg-[rgba(40,167,69,0.12)]": variant === "success",
            "text-[#92600e] bg-[rgba(240,173,78,0.14)]": variant === "warning",
            "text-[#8f1f23] bg-[rgba(220,53,69,0.12)]": variant === "danger",
            "text-text-dim bg-surface-3": variant === "neutral",
          },
          className
        )}
        {...props}
      />
    );
  }
);

Badge.displayName = "Badge";
