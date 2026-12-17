import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastSeverity = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  message?: string;
  severity?: ToastSeverity;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastItem extends ToastInput {
  id: string;
  severity: ToastSeverity;
}

interface ToastContextValue {
  notify: (input: ToastInput) => string;
  success: (title: string, message?: string) => string;
  error: (title: string, message?: string) => string;
  info: (title: string, message?: string) => string;
  warning: (title: string, message?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const SEVERITY_STYLES: Record<
  ToastSeverity,
  { border: string; iconBg: string; iconColor: string; Icon: React.FC<{ className?: string }> }
> = {
  success: {
    border: 'border-emerald-200 bg-white',
    iconBg: 'bg-emerald-50',
    iconColor: 'text-emerald-600',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-rose-200 bg-white',
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-600',
    Icon: AlertCircle,
  },
  warning: {
    border: 'border-amber-200 bg-white',
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-600',
    Icon: AlertTriangle,
  },
  info: {
    border: 'border-[#EAE7E1] bg-white',
    iconBg: 'bg-[#FFF3EE]',
    iconColor: 'text-[#E8501C]',
    Icon: Info,
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (input: ToastInput): string => {
      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const severity = input.severity ?? 'info';
      const durationMs = input.durationMs ?? 4500;

      setToasts((prev) => [{ ...input, id, severity }, ...prev].slice(0, 5));

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          dismiss(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismiss],
  );

  const success = useCallback(
    (title: string, message?: string) => notify({ title, message, severity: 'success' }),
    [notify],
  );
  const error = useCallback(
    (title: string, message?: string) => notify({ title, message, severity: 'error' }),
    [notify],
  );
  const info = useCallback(
    (title: string, message?: string) => notify({ title, message, severity: 'info' }),
    [notify],
  );
  const warning = useCallback(
    (title: string, message?: string) => notify({ title, message, severity: 'warning' }),
    [notify],
  );

  const value = useMemo(
    () => ({ notify, success, error, info, warning, dismiss }),
    [notify, success, error, info, warning, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed top-[76px] right-4 z-[9999] flex max-w-sm flex-col items-end gap-2.5 sm:right-6"
      >
        {toasts.map((toast) => {
          const style = SEVERITY_STYLES[toast.severity];
          const Icon = style.Icon;
          const hasBody = Boolean(toast.message || (toast.actionLabel && toast.onAction));
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex w-full min-w-[280px] gap-3 rounded-xl border px-3.5 py-2.5 shadow-[0_10px_28px_rgba(17,24,39,0.12)] backdrop-blur-sm transition-all ${
                hasBody ? 'items-start' : 'items-center'
              } ${style.border}`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  hasBody ? 'mt-0.5' : ''
                } ${style.iconBg} ${style.iconColor}`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold leading-snug text-[#111827]">
                  {toast.title}
                </p>
                {toast.message && (
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#4B5563]">
                    {toast.message}
                  </p>
                )}
                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onAction?.();
                      dismiss(toast.id);
                    }}
                    className="mt-1.5 text-[11.5px] font-semibold text-[#E8501C] hover:underline"
                  >
                    {toast.actionLabel}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="shrink-0 rounded-lg p-1 text-[#9CA3AF] transition-colors hover:bg-[#F3F1EC] hover:text-[#111827]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}

export function useBannerToasts(
  error?: string | null,
  setError?: (value: string | null) => void,
  notice?: string | null,
  setNotice?: (value: string | null) => void,
) {
  const toast = useToast();

  useEffect(() => {
    if (error) {
      toast.error(error);
      setError?.(null);
    }
  }, [error, setError, toast]);

  useEffect(() => {
    if (notice) {
      toast.success(notice);
      setNotice?.(null);
    }
  }, [notice, setNotice, toast]);
}

