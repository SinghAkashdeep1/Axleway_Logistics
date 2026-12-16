import { AxlewayLogo } from '@/components/ui/AxlewayLogo';
import { useApiLoaderState } from '@/lib/apiLoaderStore';

interface FullScreenLoaderProps {
  message?: string;
  submessage?: string;
  overlay?: boolean;
}

/**
 * Branded full-screen loading indicator for slow API calls, route transitions,
 * and initial session verification.
 */
export function FullScreenLoader({
  message = 'Loading...',
  submessage,
  overlay = true,
}: FullScreenLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={
        overlay
          ? 'fixed inset-0 z-[9999] flex items-center justify-center bg-[#0F1629]/45 px-4 backdrop-blur-sm'
          : 'flex min-h-[60vh] w-full items-center justify-center px-4'
      }
    >
      <div className="flex w-full max-w-xs flex-col items-center rounded-[20px] border border-[#EAE7E1] bg-white px-6 py-7 text-center shadow-xl">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-spin rounded-full border-[3px] border-[#EAE7E1] border-t-[#F32C0A]"
          />
          <AxlewayLogo iconOnly className="h-6 w-6" />
        </div>
        <p className="mt-4 text-sm font-semibold text-[#111827]">{message}</p>
        {submessage && <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">{submessage}</p>}
      </div>
    </div>
  );
}

/**
 * Automatically displays a full-screen loader when any API request takes longer
 * than the slow-request threshold (e.g. cold starts or high server latency).
 */
export function GlobalApiLoader() {
  const { isSlow, isVerySlow } = useApiLoaderState();

  if (!isSlow) {
    return null;
  }

  return (
    <FullScreenLoader
      overlay
      message="Connecting to server..."
      submessage={
        isVerySlow
          ? 'The server is taking longer than usual to respond. Please hang tight.'
          : 'Fetching your latest data...'
      }
    />
  );
}

