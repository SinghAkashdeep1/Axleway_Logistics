import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Bell, CheckCheck, Mail, Send } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination';
import { useToast } from '../../components/feedback/ToastContext';
import type { InAppNotificationItem } from '../../components/layout/NotificationBell';
import { useBackendPagination } from '../../hooks/usePagination';
import { apiRequest } from '../../lib/apiClient';

interface NotificationTemplateRow {
  id: string;
  code: string;
  name: string;
  event: string;
  channel: 'EMAIL' | 'SMS' | 'WHATSAPP';
  subject?: string | null;
  bodyTemplate: string;
  isActive: boolean;
}

interface NotificationLogRow {
  id: string;
  event: string;
  channel: string;
  templateCode: string;
  recipient: string;
  status: string;
  attempt: number;
  providerRef?: string | null;
  failureReason?: string | null;
  createdAt: string;
}

export const NotificationsPage: React.FC = () => {
  const [tab, setTab] = useState<'activity' | 'logs' | 'templates'>('activity');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const [dispatchForm, setDispatchForm] = useState({
    event: 'SHIPMENT_CREATED',
    channel: 'EMAIL' as 'EMAIL' | 'SMS' | 'WHATSAPP',
    recipient: 'customer@manhattanretail.us',
    trackingNumber: 'LKF-PH-2026-000001',
    destinationCity: 'Chicago',
  });
  const [logChannelFilter, setLogChannelFilter] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState('');

  const {
    items: activityItems,
    total: totalActivity,
    page: activityPage,
    limit: activityLimit,
    error: activityError,
    setPage: setActivityPage,
    setLimit: setActivityLimit,
    reload: reloadActivity,
  } = useBackendPagination<InAppNotificationItem>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (unreadOnly) params.set('unreadOnly', 'true');
      const res = await apiRequest<{ items: InAppNotificationItem[]; total: number }>(
        `/notifications/in-app?${params.toString()}`,
      );
      return { items: res.data.items, total: res.data.total };
    },
    [unreadOnly],
  );

  const {
    items: logs,
    total: totalLogs,
    page: logsPage,
    limit: logsLimit,
    error: logsError,
    setPage: setLogsPage,
    setLimit: setLogsLimit,
    reload: reloadLogs,
  } = useBackendPagination<NotificationLogRow>(
    async (nextPage, nextLimit) => {
      const logParams = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (logChannelFilter) logParams.set('channel', logChannelFilter);
      if (logStatusFilter) logParams.set('status', logStatusFilter);
      const res = await apiRequest<{ items: NotificationLogRow[]; total: number }>(
        `/notifications/logs?${logParams.toString()}`,
      );
      return { items: res.data.items, total: res.data.total };
    },
    [logChannelFilter, logStatusFilter],
  );

  const {
    items: templates,
    total: totalTemplates,
    page: templatesPage,
    limit: templatesLimit,
    error: templatesError,
    setPage: setTemplatesPage,
    setLimit: setTemplatesLimit,
    reload: reloadTemplates,
  } = useBackendPagination<NotificationTemplateRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: NotificationTemplateRow[]; total: number }>(
      `/notifications/templates?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (activityError) setError(activityError);
    else if (logsError) setError(logsError);
    else if (templatesError) setError(templatesError);
  }, [activityError, logsError, templatesError]);

  const [tplForm, setTplForm] = useState({
    code: '',
    name: '',
    event: 'SHIPMENT_CREATED',
    channel: 'EMAIL' as 'EMAIL' | 'SMS' | 'WHATSAPP',
    subject: '',
    bodyTemplate: 'Shipment {{trackingNumber}} status updated.',
  });

  const loadAll = async () => {
    try {
      setError(null);
      await Promise.all([reloadActivity(), reloadLogs(), reloadTemplates()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    }
  };

  const handleMarkActivityRead = async (item: InAppNotificationItem) => {
    if (!item.isRead) {
      await apiRequest(`/notifications/in-app/${item.id}/read`, { method: 'PATCH' });
      await reloadActivity();
    }
    if (item.actionUrl) {
      navigate(item.actionUrl);
    }
  };

  const handleMarkAllActivityRead = async () => {
    await apiRequest('/notifications/in-app/read-all', { method: 'POST' });
    toast.success('All notifications marked as read');
    await reloadActivity();
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await apiRequest('/notifications/templates', {
        method: 'POST',
        body: JSON.stringify({
          code: tplForm.code.trim().toUpperCase(),
          name: tplForm.name.trim(),
          event: tplForm.event,
          channel: tplForm.channel,
          subject: tplForm.subject.trim() || undefined,
          bodyTemplate: tplForm.bodyTemplate,
        }),
      });
      setNotice(`Template ${tplForm.code.trim().toUpperCase()} saved.`);
      setTplForm({
        code: '',
        name: '',
        event: 'SHIPMENT_CREATED',
        channel: 'EMAIL',
        subject: '',
        bodyTemplate: 'Shipment {{trackingNumber}} status updated.',
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template');
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await apiRequest('/notifications/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          event: dispatchForm.event,
          channel: dispatchForm.channel,
          recipient: dispatchForm.recipient,
          variables: {
            trackingNumber: dispatchForm.trackingNumber,
            destinationCity: dispatchForm.destinationCity,
          },
        }),
      });
      setNotice('Notification queued to BullMQ asynchronously.');
      toast.success('Notification Queued', `Queued ${dispatchForm.channel} notification for ${dispatchForm.recipient}.`);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to queue notification';
      setError(msg);
      toast.error('Queue Failed', msg);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Notifications & Templates</h1>
        <p className="text-sm text-slate-600">
          Asynchronous BullMQ notification delivery across Email, SMS, and WhatsApp Business.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-[#FADAC6] bg-[#FEF3EB] px-4 py-3 text-sm text-[#D95B26]">
          {notice}
        </div>
      )}

      <form
        onSubmit={handleDispatch}
        className="grid grid-cols-1 gap-3 rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm md:grid-cols-5"
      >
        <select
          value={dispatchForm.event}
          onChange={(e) => setDispatchForm({ ...dispatchForm, event: e.target.value })}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        >
          <option value="SHIPMENT_CREATED">SHIPMENT_CREATED</option>
          <option value="PICKUP_CONFIRMED">PICKUP_CONFIRMED</option>
          <option value="DISPATCHED">DISPATCHED</option>
          <option value="IN_TRANSIT">IN_TRANSIT</option>
          <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
          <option value="DELIVERED">DELIVERED</option>
          <option value="DELIVERY_FAILED">DELIVERY_FAILED</option>
          <option value="SUBSCRIPTION_EVENT">SUBSCRIPTION_EVENT</option>
        </select>
        <select
          value={dispatchForm.channel}
          onChange={(e) =>
            setDispatchForm({
              ...dispatchForm,
              channel: e.target.value as 'EMAIL' | 'SMS' | 'WHATSAPP',
            })
          }
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        >
          <option value="EMAIL">EMAIL</option>
          <option value="SMS">SMS</option>
          <option value="WHATSAPP">WHATSAPP</option>
        </select>
        <input
          required
          placeholder="Recipient"
          value={dispatchForm.recipient}
          onChange={(e) => setDispatchForm({ ...dispatchForm, recipient: e.target.value })}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        />
        <input
          placeholder="Tracking #"
          value={dispatchForm.trackingNumber}
          onChange={(e) => setDispatchForm({ ...dispatchForm, trackingNumber: e.target.value })}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="portal-pill-brand inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold"
        >
          <Send className="h-3.5 w-3.5" /> Queue Test Send
        </button>
      </form>

      <div className="portal-tab-bar">
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`portal-tab ${tab === 'activity' ? 'portal-tab-active' : ''}`}
        >
          <Activity className="h-3.5 w-3.5" /> Activity Feed ({totalActivity})
        </button>
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`portal-tab ${tab === 'logs' ? 'portal-tab-active' : ''}`}
        >
          <Bell className="h-3.5 w-3.5" /> Delivery History ({logs.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('templates')}
          className={`portal-tab ${tab === 'templates' ? 'portal-tab-active' : ''}`}
        >
          <Mail className="h-3.5 w-3.5" /> Templates ({templates.length})
        </button>
      </div>

      {tab === 'activity' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
                className="rounded border-[#EAE7E1]"
              />
              Show unread only
            </label>
            <button
              type="button"
              onClick={handleMarkAllActivityRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7E1] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-[#FAF9F7]"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all as read
            </button>
          </div>

          <div className="divide-y divide-[#F0EDE6] overflow-hidden rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
            {activityItems.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                No activity notifications yet.
              </div>
            ) : (
              activityItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMarkActivityRead(item)}
                  className={`flex w-full items-start justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-[#FAF9F7] ${
                    !item.isRead ? 'bg-[#FFFBF9]' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {!item.isRead && <span className="h-2 w-2 rounded-full bg-[#E8501C]" />}
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <span className="rounded-full bg-[#F3F1EC] px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {item.event}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{item.message}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </button>
              ))
            )}
          </div>

          <Pagination
            page={activityPage}
            limit={activityLimit}
            total={totalActivity}
            onPageChange={setActivityPage}
            onLimitChange={setActivityLimit}
          />
        </div>
      )}

      {tab === 'logs' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select
              value={logChannelFilter}
              onChange={(e) => setLogChannelFilter(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-1.5 text-xs"
            >
              <option value="">All Channels</option>
              <option value="EMAIL">EMAIL</option>
              <option value="SMS">SMS</option>
              <option value="WHATSAPP">WHATSAPP</option>
            </select>
            <select
              value={logStatusFilter}
              onChange={(e) => setLogStatusFilter(e.target.value)}
              className="rounded-lg border border-[#EAE7E1] bg-white px-3 py-1.5 text-xs"
            >
              <option value="">All Statuses</option>
              <option value="QUEUED">QUEUED</option>
              <option value="SENT">SENT</option>
              <option value="FAILED">FAILED</option>
              <option value="DEAD_LETTER">DEAD_LETTER</option>
            </select>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
          {logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No notification delivery logs yet.
            </div>
          ) : (
            <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Event / Template</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Attempt</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-medium">{l.event}</td>
                    <td className="px-4 py-3 text-xs">{l.channel}</td>
                    <td className="px-4 py-3 text-xs">{l.recipient}</td>
                    <td className="px-4 py-3 text-xs">{l.attempt}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-semibold">{l.status}</span>
                      {l.failureReason ? ` (${l.failureReason})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          </div>
          {totalLogs > 0 && (
            <div className="px-4 pb-3">
              <Pagination
                page={logsPage}
                limit={logsLimit}
                total={totalLogs}
                onPageChange={setLogsPage}
                onLimitChange={setLogsLimit}
                itemLabel="logs"
              />
            </div>
          )}
        </div>
      )}

      {tab === 'templates' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveTemplate}
            className="grid grid-cols-1 gap-3 rounded-xl border border-[#EAE7E1] bg-white p-4 text-xs shadow-sm md:grid-cols-3"
          >
            <input
              required
              placeholder="Code (e.g. TPL-DELIVERED-SMS)"
              value={tplForm.code}
              onChange={(e) => setTplForm({ ...tplForm, code: e.target.value })}
              className="rounded border border-[#EAE7E1] px-2.5 py-1.5"
            />
            <input
              required
              placeholder="Template Name"
              value={tplForm.name}
              onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
              className="rounded border border-[#EAE7E1] px-2.5 py-1.5"
            />
            <div className="flex gap-2">
              <input
                required
                placeholder="Event"
                value={tplForm.event}
                onChange={(e) => setTplForm({ ...tplForm, event: e.target.value })}
                className="flex-1 rounded border border-[#EAE7E1] px-2.5 py-1.5"
              />
              <select
                value={tplForm.channel}
                onChange={(e) =>
                  setTplForm({ ...tplForm, channel: e.target.value as 'EMAIL' | 'SMS' | 'WHATSAPP' })
                }
                className="rounded border border-[#EAE7E1] bg-white px-2 py-1.5"
              >
                <option value="EMAIL">EMAIL</option>
                <option value="SMS">SMS</option>
                <option value="WHATSAPP">WHATSAPP</option>
              </select>
            </div>
            <input
              placeholder="Subject (Email only)"
              value={tplForm.subject}
              onChange={(e) => setTplForm({ ...tplForm, subject: e.target.value })}
              className="rounded border border-[#EAE7E1] px-2.5 py-1.5"
            />
            <input
              required
              placeholder="Body Template ({{trackingNumber}})"
              value={tplForm.bodyTemplate}
              onChange={(e) => setTplForm({ ...tplForm, bodyTemplate: e.target.value })}
              className="rounded border border-[#EAE7E1] px-2.5 py-1.5 md:col-span-2"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#111827] px-3 py-1.5 font-semibold text-white md:w-fit"
            >
              Save Template
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {templates.map((t) => (
            <div key={t.id} className="rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-slate-900">{t.name}</div>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-mono">
                  {t.channel}
                </span>
              </div>
              <div className="mt-1 text-xs font-mono text-[#D95B26]">{t.event}</div>
              {t.subject && <div className="mt-2 text-xs font-medium">{t.subject}</div>}
              <p className="mt-1 text-xs text-slate-600">{t.bodyTemplate}</p>
            </div>
          ))}
          </div>
          <Pagination
            page={templatesPage}
            limit={templatesLimit}
            total={totalTemplates}
            onPageChange={setTemplatesPage}
            onLimitChange={setTemplatesLimit}
            itemLabel="templates"
          />
        </div>
      )}
    </div>
  );
};
