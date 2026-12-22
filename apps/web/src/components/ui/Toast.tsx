import { forwardRef } from "react";
import { cn } from "../../lib/utils";
import type { Toast as ToastType } from "../../hooks/useToast";

export interface ToastProps {
  toast: ToastType;
  onRemove: (id: string) => void;
}

export const Toast = forwardRef<HTMLDivElement, ToastProps>(
  ({ toast, onRemove }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "flex items-start gap-3 px-4 py-3 rounded-md shadow-lg min-w-[280px]",
          "text-white animate-[toast-in_150ms_cubic-bezier(0.22,1,0.36,1)]",
          {
            "bg-text": toast.type === "info",
            "bg-success": toast.type === "success",
            "bg-warning": toast.type === "warning",
            "bg-danger": toast.type === "error",
          }
        )}
        role="alert"
      >
        <span className="flex-1 text-body-sm">{toast.message}</span>
        <button
          onClick={() => onRemove(toast.id)}
          className="text-white/80 hover:text-white"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
    );
  }
);

Toast.displayName = "Toast";

export interface ToastStackProps {
  toasts: ToastType[];
  onRemove: (id: string) => void;
}

export const ToastStack = forwardRef<HTMLDivElement, ToastStackProps>(
  ({ toasts, onRemove }, ref) => {
    if (toasts.length === 0) return null;

    return (
      <div
        ref={ref}
        className="fixed right-6 bottom-6 z-60 flex flex-col gap-2 max-w-[calc(100vw-48px)]"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onRemove={onRemove} />
        ))}
      </div>
    );
  }
);

ToastStack.displayName = "ToastStack";
