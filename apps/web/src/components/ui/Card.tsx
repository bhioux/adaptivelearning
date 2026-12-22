import { type HTMLAttributes, forwardRef } from "react";
import { cn } from "../../lib/utils";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "flat" | "interactive";
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "bg-surface border border-border-subtle rounded-lg shadow-sm",
          "transition-shadow duration-fast",
          variant === "interactive" && "hover:shadow-md cursor-pointer",
          variant === "flat" && "shadow-none",
          className
        )}
        {...props}
      />
    );
  }
);

Card.displayName = "Card";

export type CardHeaderProps = HTMLAttributes<HTMLDivElement>;

export const CardHeader = forwardRef<HTMLDivElement, CardHeaderProps>(
  ({ className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn("px-5 py-4 border-b border-border-subtle", className)}
        {...props}
      />
    );
  }
);

CardHeader.displayName = "CardHeader";

export type CardBodyProps = HTMLAttributes<HTMLDivElement>;

export const CardBody = forwardRef<HTMLDivElement, CardBodyProps>(
  ({ className, ...props }, ref) => {
    return <div ref={ref} className={cn("px-5 py-4", className)} {...props} />;
  }
);

CardBody.displayName = "CardBody";

export type CardFooterProps = HTMLAttributes<HTMLDivElement>;

export const CardFooter = forwardRef<HTMLDivElement, CardFooterProps>(
  ({ className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn("px-5 py-4 border-t border-border-subtle flex gap-3 justify-end", className)}
        {...props}
      />
    );
  }
);

CardFooter.displayName = "CardFooter";
