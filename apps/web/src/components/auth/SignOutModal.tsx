import { useEffect, useState } from 'react';
import { StatusBadge } from '@logistics/ui';
import { Laptop, LogOut, ShieldAlert, Smartphone, X } from 'lucide-react';
import { apiRequest } from '@/lib/apiClient';

interface ActiveSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent?: boolean;
}

function formatDeviceLabel(ua: string | null): { label: string; isMobile: boolean } {
  if (!ua) return { label: 'Unknown Browser / Client', isMobile: false };
  const isMobile = /Mobile|Android|iPhone|iPad/i.test(ua);
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
      ? 'Chrome'
      : /Firefox/i.test(ua)
        ? 'Firefox'
        : /Safari/i.test(ua)
          ? 'Safari'
          : 'Web Client';
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS/i.test(ua)
      ? 'macOS'
      : /Linux/i.test(ua)
        ? 'Linux'
        : /Android/i.test(ua)
          ? 'Android'
          : /iPhone|iPad/i.test(ua)
            ? 'iOS'
            : 'Device';
  return { label: `${browser} on ${os}`, isMobile };
}

interface SignOutModalProps {
  open: boolean;
  onClose: () => void;
  onLogoutCurrent: () => Promise<void>;
  onLogoutAll: () => Promise<void>;
}

export function SignOutModal({ open, onClose, onLogoutCurrent, onLogoutAll }: SignOutModalProps) {
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyMode, setBusyMode] = useState<'current' | 'all' | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void apiRequest<ActiveSession[]>('/auth/sessions')
      .then((res) => setSessions(res.data))
      .catch(() => setSessions([]))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const handleCurrent = async () => {
    setBusyMode('current');
    try {
      await onLogoutCurrent();
    } finally {
      setBusyMode(null);
    }
  };

  const handleAll = async () => {
    setBusyMode('all');
    try {
      await onLogoutAll();
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-[20px] border border-[#EAE7E1] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <div>
              <h2 id="signout-modal-title" className="text-base font-bold text-[#111827]">
                Confirm Sign Out
              </h2>
              <p className="text-xs text-[#8A8F98]">
                Choose whether to end only this session or sign out across all logged-in devices.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close sign out dialog"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#8A8F98] hover:bg-[#FAF9F7] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8F98]">
            Active Logged-In Devices ({sessions.length})
          </p>
          <div className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-2xl border border-[#EAE7E1] bg-[#FAF9F7] p-2.5">
            {loading ? (
              <p className="py-4 text-center text-xs text-[#8A8F98]">Loading active devices...</p>
            ) : sessions.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#8A8F98]">
                Only your current browser session is active.
              </p>
            ) : (
              sessions.map((s) => {
                const { label, isMobile } = formatDeviceLabel(s.userAgent);
                const DeviceIcon = isMobile ? Smartphone : Laptop;
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#EAE7E1] bg-white px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <DeviceIcon className="h-4 w-4 shrink-0 text-[#E8501C]" />
                      <div>
                        <p className="font-semibold text-[#111827]">{label}</p>
                        <p className="font-mono text-[10px] text-[#8A8F98]">
                          IP: {s.ipAddress ?? '—'} · Signed in{' '}
                          {new Date(s.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    {s.isCurrent && <StatusBadge label="This Device" tone="success" />}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-[#EAE7E1] bg-[#FAF9F7] p-3 text-[11px] text-[#4B5563] space-y-1">
          <p>
            <strong className="text-[#111827]">This device only:</strong> Revokes your current
            session token. Other devices stay signed in.
          </p>
          <p>
            <strong className="text-[#DC2626]">All devices:</strong> Immediately revokes every
            active session shown above and requires signing in again everywhere.
          </p>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={onClose}
            className="rounded-full border border-[#EAE7E1] bg-white px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#FAF9F7]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => void handleCurrent()}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            {busyMode === 'current' ? 'Signing out...' : 'Sign out this device'}
          </button>
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => void handleAll()}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {busyMode === 'all' ? 'Revoking all...' : 'Sign out all devices'}
          </button>
        </div>
      </div>
    </div>
  );
}
