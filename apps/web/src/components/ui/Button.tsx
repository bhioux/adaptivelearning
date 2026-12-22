import { type ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "../../lib/utils";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "outline" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", fullWidth = false, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-md font-semibold text-body-sm transition-all duration-fast",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          "disabled:opacity-45 disabled:cursor-not-allowed",
          {
            "bg-action text-action-fg border-transparent hover:bg-action-dark": variant === "primary",
            "bg-secondary-light text-secondary border-transparent": variant === "secondary",
            "bg-transparent border-transparent hover:bg-surface-2": variant === "ghost",
            "bg-transparent text-primary border border-primary hover:bg-primary-bg": variant === "outline",
            "bg-danger text-white border-transparent hover:opacity-92": variant === "danger",
            "bg-success text-white border-transparent hover:opacity-92": variant === "success",
          },
          {
            "px-3 py-2 text-caption rounded-sm": size === "sm",
            "px-5 py-2.5 rounded-md": size === "md",
            "px-7 py-3 text-body rounded-md": size === "lg",
          },
          fullWidth && "w-full",
          className
        )}
        {...props}
      />
    );
  }
);

Button.displayName = "Button";
