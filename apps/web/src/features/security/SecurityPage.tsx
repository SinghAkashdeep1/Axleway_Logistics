import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StatusBadge } from '@logistics/ui';
import { Laptop, ShieldAlert, Smartphone } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { parseApiError, ValidationAlert } from '@/components/ui/FormFeedback';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/apiClient';

interface SessionRow {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  createdAt: string;
  isCurrent?: boolean;
}

interface LoginActivityRow {
  id: string;
  email: string;
  success: boolean;
  failureReason: string | null;
  ipAddress: string | null;
  createdAt: string;
}

function formatDevice(ua: string | null): { label: string; isMobile: boolean } {
  if (!ua) return { label: 'Browser Session', isMobile: false };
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

export function SecurityPage() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [confirmSession, setConfirmSession] = useState<SessionRow | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const {
    items: sessions,
    total: totalSessions,
    page: sessionsPage,
    limit: sessionsLimit,
    error: sessionsError,
    setPage: setSessionsPage,
    setLimit: setSessionsLimit,
    reload: reloadSessions,
  } = useBackendPagination<SessionRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: SessionRow[]; total: number }>(
      `/auth/sessions?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const {
    items: activities,
    total: totalActivities,
    page: activitiesPage,
    limit: activitiesLimit,
    error: activitiesError,
    setPage: setActivitiesPage,
    setLimit: setActivitiesLimit,
    reload: reloadActivities,
  } = useBackendPagination<LoginActivityRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: LoginActivityRow[]; total: number }>(
      `/auth/login-activity?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (sessionsError) setError(sessionsError);
    else if (activitiesError) setError(activitiesError);
  }, [sessionsError, activitiesError]);

  const load = useCallback(async () => {
    setError(null);
    await Promise.all([reloadSessions(), reloadActivities()]);
  }, [reloadSessions, reloadActivities]);

  const confirmAndRevoke = async () => {
    if (!confirmSession) return;
    const target = confirmSession;
    setRevokingId(target.id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/auth/sessions/${target.id}`, { method: 'DELETE' });
      setConfirmSession(null);
      if (target.isCurrent) {
        await refreshUser();
        navigate('/login', { replace: true });
        return;
      }
      setNotice('Session revoked successfully.');
      await load();
    } catch (err) {
      setError(parseApiError(err, 'Failed to revoke session').summary);
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions & Login Activity"
        subtitle="Inspect active HTTP-only cookie sessions and recent authentication events."
        breadcrumbs={[
          { label: 'Administration', to: '/dashboard' },
          { label: 'Sessions & Activity' },
        ]}
      />

      <ValidationAlert error={error} />
      {notice && (
        <div className="rounded-xl border border-[#BCE3D5] bg-[#E9F5F0] p-3 text-xs text-[#218765]">
          {notice}
        </div>
      )}

      {confirmSession && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FCECEB] text-[#D9534F]">
                <ShieldAlert className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#111827]">Revoke Active Session?</h2>
                <p className="mt-1 text-xs text-slate-600">
                  {confirmSession.isCurrent
                    ? 'This is your current browser session. Revoking it will sign you out immediately.'
                    : `This will immediately terminate the session on ${formatDevice(confirmSession.userAgent).label} (IP: ${confirmSession.ipAddress ?? 'unknown'}).`}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={revokingId !== null}
                onClick={() => setConfirmSession(null)}
                className="rounded-lg border border-[#E6E3DC] px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F3F1EC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={revokingId !== null}
                onClick={() => void confirmAndRevoke()}
                className="rounded-lg bg-[#D9534F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b84340] disabled:opacity-60"
              >
                {revokingId ? 'Revoking...' : 'Confirm Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Card title={`Active Sessions (${totalSessions})`}>
        <div className="space-y-3">
          {sessions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No active sessions found.</p>
          ) : (
            sessions.map((s) => {
              const { label, isMobile } = formatDevice(s.userAgent);
              const DeviceIcon = isMobile ? Smartphone : Laptop;
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-[#F3F1EC]/40 p-3.5 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <DeviceIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#E8501C]" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#111827]">{label}</span>
                        {s.isCurrent && <StatusBadge label="This Device" tone="success" />}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {s.id} · IP: {s.ipAddress ?? 'unknown'} · Expires:{' '}
                        {new Date(s.expiresAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmSession(s)}
                    className="rounded-lg border border-[#F6C8C6] bg-[#FCECEB] px-3 py-1.5 font-semibold text-[#D9534F] transition-colors hover:bg-[#f9dedd]"
                  >
                    Revoke
                  </button>
                </div>
              );
            })
          )}
        </div>
        {totalSessions > 0 && (
          <Pagination
            page={sessionsPage}
            limit={sessionsLimit}
            total={totalSessions}
            onPageChange={setSessionsPage}
            onLimitChange={setSessionsLimit}
            itemLabel="sessions"
          />
        )}
      </Card>

      <Card title="Recent Login Activity">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E6E3DC] uppercase text-slate-500">
                <th className="py-2 pr-4">Timestamp</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">IP</th>
                <th className="py-2">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E3DC]/60">
              {activities.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-4 font-mono text-slate-600">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge
                      label={a.success ? 'SUCCESS' : 'FAILED'}
                      tone={a.success ? 'success' : 'danger'}
                    />
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-slate-600">{a.ipAddress ?? '—'}</td>
                  <td className="py-2.5 text-slate-600">{a.failureReason ?? 'Authenticated'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={activitiesPage}
          limit={activitiesLimit}
          total={totalActivities}
          onPageChange={setActivitiesPage}
          onLimitChange={setActivitiesLimit}
          itemLabel="login events"
        />
      </Card>
    </div>
  );
}
