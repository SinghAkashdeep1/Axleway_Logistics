import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { apiRequest } from '@/lib/apiClient';
import { useToast, type ToastSeverity } from '@/components/feedback/ToastContext';

export interface InAppNotificationItem {
  id: string;
  event: string;
  title: string;
  message: string;
  severity: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  resourceType?: string | null;
  resourceId?: string | null;
  actionUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationBellProps {
  viewAllHref?: string;
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffSec = Math.max(0, Math.floor(diffMs / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function mapSeverity(sev: InAppNotificationItem['severity']): ToastSeverity {
  switch (sev) {
    case 'SUCCESS':
      return 'success';
    case 'WARNING':
      return 'warning';
    case 'ERROR':
      return 'error';
    default:
      return 'info';
  }
}

function SeverityIcon({ severity }: { severity: InAppNotificationItem['severity'] }) {
  switch (severity) {
    case 'SUCCESS':
      return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
    case 'WARNING':
      return <AlertTriangle className="h-4 w-4 text-amber-600" />;
    case 'ERROR':
      return <AlertCircle className="h-4 w-4 text-rose-600" />;
    default:
      return <Info className="h-4 w-4 text-[#E8501C]" />;
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ viewAllHref }) => {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<InAppNotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const prevUnreadRef = useRef<number>(0);
  const lastToastedIdRef = useRef<string | null>(null);

  const navigate = useNavigate();
  const toast = useToast();

  const fetchNotifications = useCallback(
    async (announceNew = false) => {
      try {
        const res = await apiRequest<{
          items: InAppNotificationItem[];
          unreadCount: number;
        }>('/notifications/in-app?limit=15', undefined, true, { skipGlobalLoader: true });

        const nextItems = res.data.items ?? [];
        const nextUnread = res.data.unreadCount ?? 0;

        if (
          announceNew &&
          initializedRef.current &&
          nextUnread > prevUnreadRef.current &&
          nextItems.length > 0
        ) {
          const newest = nextItems.find((n) => !n.isRead) ?? nextItems[0];
          if (newest && newest.id !== lastToastedIdRef.current) {
            lastToastedIdRef.current = newest.id;
            toast.notify({
              title: newest.title,
              message: newest.message,
              severity: mapSeverity(newest.severity),
              actionLabel: newest.actionUrl ? 'View' : undefined,
              onAction: newest.actionUrl ? () => navigate(newest.actionUrl!) : undefined,
            });
          }
        }

        if (!initializedRef.current && nextItems.length > 0) {
          lastToastedIdRef.current = nextItems[0].id;
        }

        initializedRef.current = true;
        prevUnreadRef.current = nextUnread;
        setItems(nextItems);
        setUnreadCount(nextUnread);
      } catch {
        // Ignore transient polling failures
      }
    },
    [navigate, toast],
  );

  useEffect(() => {
    void fetchNotifications(false);
    const intervalId = setInterval(() => {
      void fetchNotifications(true);
    }, 30_000);

    const onActivityMutated = () => {
      void fetchNotifications(true);
    };
    window.addEventListener('logistics:activity-mutated', onActivityMutated);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('logistics:activity-mutated', onActivityMutated);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void fetchNotifications(false).finally(() => setLoading(false));

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, fetchNotifications]);

  const handleMarkRead = async (item: InAppNotificationItem) => {
    if (!item.isRead) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
      prevUnreadRef.current = Math.max(0, prevUnreadRef.current - 1);
      try {
        await apiRequest(`/notifications/in-app/${item.id}/read`, { method: 'PATCH' }, true, {
          skipGlobalLoader: true,
        });
      } catch {
        // ignore
      }
    }
    setOpen(false);
    if (item.actionUrl) {
      navigate(item.actionUrl);
    }
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    prevUnreadRef.current = 0;
    try {
      await apiRequest('/notifications/in-app/read-all', { method: 'POST' }, true, {
        skipGlobalLoader: true,
      });
    } catch {
      // ignore
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="Notifications"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#EAE7E1] bg-white text-[#4B5563] transition-colors hover:bg-[#FAF9F7] hover:text-[#111827]"
      >
        <Bell className="h-3.5 w-3.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E8501C] px-1 text-[10px] font-bold leading-none text-white shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Activity notifications"
          className="absolute right-0 z-50 mt-2 w-80 sm:w-96 overflow-hidden rounded-2xl border border-[#EAE7E1] bg-white shadow-[0_18px_40px_rgba(17,24,39,0.14)]"
        >
          <div className="flex items-center justify-between border-b border-[#F0EDE6] px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-semibold text-[#111827]">Activity Notifications</h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#FFF3EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#E8501C]">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4B5563] hover:text-[#E8501C]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-[#F5F3EE]">
            {loading && items.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-[#6B7280]">
                Loading notifications...
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="mx-auto h-6 w-6 text-[#D1D5DB]" />
                <p className="mt-2 text-[12.5px] font-medium text-[#4B5563]">
                  You&apos;re all caught up
                </p>
                <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                  Activity updates will appear here as actions happen.
                </p>
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMarkRead(item)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAF9F7] ${
                    !item.isRead ? 'bg-[#FFFBF9]' : ''
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    <SeverityIcon severity={item.severity} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-[12.5px] leading-snug ${
                          item.isRead ? 'font-medium text-[#374151]' : 'font-semibold text-[#111827]'
                        }`}
                      >
                        {item.title}
                      </p>
                      {!item.isRead && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#E8501C]" />
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11.5px] text-[#6B7280]">
                      {item.message}
                    </p>
                    <p className="mt-1 text-[10.5px] text-[#9CA3AF]">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          {viewAllHref && (
            <div className="border-t border-[#F0EDE6] bg-[#FAF9F7] px-4 py-2.5 text-center">
              <Link
                to={viewAllHref}
                onClick={() => setOpen(false)}
                className="text-[12px] font-semibold text-[#E8501C] hover:underline"
              >
                View all notifications &amp; logs
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

