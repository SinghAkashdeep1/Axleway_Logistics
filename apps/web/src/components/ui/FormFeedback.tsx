import { useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { useToast } from '@/components/feedback/ToastContext';
import { ApiClientError } from '@/lib/apiClient';

export interface ParsedApiError {
  summary: string;
  details: string[];
}

export function parseApiError(err: unknown, fallback = 'Operation failed'): ParsedApiError {
  if (err instanceof ApiClientError) {
    const details = Array.isArray(err.details)
      ? err.details.map((d) => String(d)).filter(Boolean)
      : [];
    return {
      summary: err.message || fallback,
      details: details.filter((d) => d !== err.message),
    };
  }
  if (err instanceof Error) {
    return { summary: err.message || fallback, details: [] };
  }
  return { summary: fallback, details: [] };
}

export function fieldInputClass(hasError: boolean, extra = ''): string {
  return `w-full rounded-xl border px-3 py-2 text-xs transition-colors focus:outline-none ${
    hasError
      ? 'border-[#DC2626] bg-[#FEF2F2]/40 text-[#111827] focus:border-[#DC2626]'
      : 'border-[#EAE7E1] bg-[#FAF9F7] text-[#111827] focus:border-[#E8501C] focus:bg-white'
  } ${extra}`.trim();
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#D9534F]">
      <AlertCircle className="h-3 w-3 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export function ValidationAlert({
  error,
  details = [],
}: {
  error: string | null;
  details?: string[];
}) {
  const toast = useToast();

  useEffect(() => {
    if (!error) return;
    toast.error(error, details.length > 0 ? details.join(' • ') : undefined);
  }, [error, details, toast]);

  return null;
}
