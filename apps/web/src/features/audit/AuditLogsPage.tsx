import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { Pagination } from '../../components/ui/Pagination';
import { useBackendPagination } from '../../hooks/usePagination';
import { apiRequest } from '../../lib/apiClient';

interface AuditLogRow {
  id: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  correlationId?: string | null;
  createdAt: string;
  actorUser?: { email: string; firstName: string; lastName: string } | null;
}

export const AuditLogsPage: React.FC = () => {
  const [resourceType, setResourceType] = useState('');
  const [action, setAction] = useState('');
  const [searchAction, setSearchAction] = useState('');

  const {
    items: logs,
    total: totalLogs,
    page,
    limit,
    loading,
    error,
    setPage,
    setLimit,
    reload: loadLogs,
  } = useBackendPagination<AuditLogRow>(
    async (nextPage, nextLimit) => {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(nextLimit),
      });
      if (resourceType) params.set('resourceType', resourceType);
      if (searchAction.trim()) params.set('action', searchAction.trim());
      const res = await apiRequest<{
        items: AuditLogRow[];
        total?: number;
        meta?: { total: number };
      }>(`/audit/logs?${params.toString()}`);
      return { items: res.data.items, total: res.data.meta?.total ?? res.data.total ?? 0 };
    },
    [resourceType, searchAction],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Immutable Audit Trails</h1>
        <p className="text-sm text-slate-600">
          Append-only security and operational audit log protected by PostgreSQL triggers.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EAE7E1] bg-white p-4 shadow-sm">
        <select
          aria-label="Filter by entity type"
          value={resourceType}
          onChange={(e) => setResourceType(e.target.value)}
          className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        >
          <option value="">All Entities</option>
          <option value="User">User</option>
          <option value="Role">Role</option>
          <option value="Shipment">Shipment</option>
          <option value="Booking">Booking</option>
          <option value="PickupRequest">Pickup Request</option>
          <option value="Hub">Hub</option>
          <option value="Branch">Branch</option>
          <option value="DeliveryAgent">Delivery Agent</option>
          <option value="UserSession">User Session</option>
          <option value="Company">Company</option>
          <option value="TenantOperationalSetting">Operational Settings</option>
        </select>
        <input
          placeholder="Filter by action..."
          value={action}
          onChange={(e) => setAction(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setSearchAction(action);
            }
          }}
          className="flex-1 min-w-[200px] rounded-lg border border-[#EAE7E1] px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => {
            if (searchAction !== action) setSearchAction(action);
            else void loadLogs();
          }}
          className="rounded-full bg-[#111827] px-4 py-2 text-sm font-semibold text-white"
        >
          Search
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#EAE7E1] bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No audit records found.</div>
        ) : (
          <table className="min-w-full divide-y divide-[#EAE7E1] text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Correlation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {log.actorUser ? log.actorUser.email : 'System'}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-900">
                      <ShieldAlert className="h-3.5 w-3.5 text-[#E8501C]" />
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {log.resourceType} {log.resourceId ? `(${log.resourceId.slice(0, 8)})` : ''}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {log.correlationId ?? '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && totalLogs > 0 && (
          <div className="px-4 pb-3">
            <Pagination
              page={page}
              limit={limit}
              total={totalLogs}
              onPageChange={setPage}
              onLimitChange={setLimit}
              itemLabel="audit logs"
            />
          </div>
        )}
      </div>
    </div>
  );
};
