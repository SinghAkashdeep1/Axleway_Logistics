import { useEffect, useState, type FormEvent } from 'react';
import type { TenantUserSummary } from '@logistics/shared-types';
import { StatusBadge } from '@logistics/ui';
import { isValidInternationalPhone } from '@logistics/validation';
import { Eye, Pencil, Plus, UserCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { PhoneInput } from '@/components/ui/PhoneInput';
import {
  FieldError,
  fieldInputClass,
  parseApiError,
  ValidationAlert,
} from '@/components/ui/FormFeedback';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest } from '@/lib/apiClient';

interface AgentRow {
  id: string;
  agentCode: string;
  userId?: string | null;
  fullName: string;
  phone: string;
  email: string | null;
  hubId?: string | null;
  hub?: { id: string; code: string; name: string } | null;
  zoneName: string | null;
  vehicleType: string | null;
  availability: 'AVAILABLE' | 'ON_ROUTE' | 'OFF_DUTY';
  isActive: boolean;
  _count: { assignments: number; attempts: number; pods: number };
}

interface AgentDetailResponse extends AgentRow {
  assignments: Array<{
    id: string;
    status: string;
    assignedAt: string;
    shipment?: { trackingNumber: string; receiverName: string; destinationCity: string; status: string };
  }>;
  attempts: Array<{
    id: string;
    attemptNumber: number;
    outcome: string;
    failureReason: string | null;
    attemptedAt: string;
  }>;
  performance: { completedDeliveries: number; failedAttempts: number };
}

type AgentFieldErrors = Partial<Record<'agentCode' | 'fullName' | 'phone', string>>;

function formatUserOptionLabel(
  u: Pick<TenantUserSummary, 'employeeId' | 'firstName' | 'middleName' | 'lastName' | 'email'>,
): string {
  const fullName = [u.firstName, u.middleName, u.lastName].filter(Boolean).join(' ').trim();
  const displayName = fullName || u.email;
  return u.employeeId ? `${u.employeeId} — ${displayName}` : displayName;
}

export function AgentsPage() {
  const { hasPermission } = useAuth();
  const [hubs, setHubs] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [users, setUsers] = useState<TenantUserSummary[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [agentCode, setAgentCode] = useState('');
  const [userId, setUserId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [hubId, setHubId] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [vehicleType, setVehicleType] = useState('Motorcycle');
  const [fieldErrors, setFieldErrors] = useState<AgentFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  // Edit & Detail state
  const [editingAgent, setEditingAgent] = useState<AgentRow | null>(null);
  const [editUserId, setEditUserId] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editHubId, setEditHubId] = useState('');
  const [editZoneName, setEditZoneName] = useState('');
  const [editVehicleType, setEditVehicleType] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<AgentDetailResponse | null>(null);

  const {
    items: agents,
    total,
    page,
    limit,
    loading,
    error: loadError,
    setPage,
    setLimit,
    reload: load,
  } = useBackendPagination<AgentRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: AgentRow[]; total: number }>(
      `/agents?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (loadError) setError(loadError);
  }, [loadError]);

  useEffect(() => {
    if (!hasPermission('hubs:view')) return;
    apiRequest<Array<{ id: string; code: string; name: string }>>('/hubs')
      .then((hubsRes) => setHubs(hubsRes.data ?? []))
      .catch(() => {});
  }, [hasPermission]);

  useEffect(() => {
    if (!hasPermission('users:view')) return;
    apiRequest<{ items: TenantUserSummary[] }>('/users?page=1&limit=100')
      .then((usersRes) => setUsers(usersRes.data?.items ?? []))
      .catch(() => {});
  }, [hasPermission]);

  const validateForm = (): AgentFieldErrors => {
    const errs: AgentFieldErrors = {};
    const code = agentCode.trim();
    const name = fullName.trim();
    const contact = phone.trim();

    if (!code) {
      errs.agentCode = 'Agent code is required (e.g. AGT-NCR-003).';
    } else if (code.length < 2 || code.length > 32) {
      errs.agentCode = 'Agent code must be between 2 and 32 characters.';
    }

    if (!name) {
      errs.fullName = 'Agent full name is required.';
    } else if (name.length < 2) {
      errs.fullName = 'Full name must be at least 2 characters.';
    }

    if (!contact) {
      errs.phone = 'Phone number is required.';
    } else if (!isValidInternationalPhone(contact)) {
      errs.phone = 'Enter a valid phone number for the selected country.';
    }

    return errs;
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDetails([]);

    const errs = validateForm();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await apiRequest('/agents', {
        method: 'POST',
        body: JSON.stringify({
          agentCode: agentCode.trim().toUpperCase(),
          userId: userId || undefined,
          fullName: fullName.trim(),
          phone: phone.trim(),
          hubId: hubId || undefined,
          zoneName: zoneName.trim() || undefined,
          vehicleType: vehicleType.trim() || undefined,
        }),
      });
      setAgentCode('');
      setUserId('');
      setFullName('');
      setPhone('');
      setHubId('');
      setZoneName('');
      setFieldErrors({});
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Agent creation failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (a: AgentRow) => {
    try {
      setError(null);
      setErrorDetails([]);
      await apiRequest(`/agents/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !a.isActive }),
      });
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to update agent status');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const cycleAvailability = async (a: AgentRow) => {
    const next =
      a.availability === 'AVAILABLE'
        ? 'ON_ROUTE'
        : a.availability === 'ON_ROUTE'
          ? 'OFF_DUTY'
          : 'AVAILABLE';
    try {
      setError(null);
      setErrorDetails([]);
      await apiRequest(`/agents/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ availability: next }),
      });
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to update availability');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const openEditAgent = (a: AgentRow) => {
    setEditingAgent(a);
    setEditUserId(a.userId ?? '');
    setEditFullName(a.fullName);
    setEditPhone(a.phone);
    setEditHubId(a.hubId ?? a.hub?.id ?? '');
    setEditZoneName(a.zoneName ?? '');
    setEditVehicleType(a.vehicleType ?? '');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingAgent) return;
    if (!isValidInternationalPhone(editPhone)) {
      setError('Enter a valid phone number for the selected country.');
      return;
    }
    try {
      setError(null);
      await apiRequest(`/agents/${editingAgent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          userId: editUserId || '',
          fullName: editFullName.trim(),
          phone: editPhone.trim(),
          hubId: editHubId || undefined,
          zoneName: editZoneName.trim() || undefined,
          vehicleType: editVehicleType.trim() || undefined,
        }),
      });
      setEditingAgent(null);
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to update agent');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const viewAgentDetail = async (a: AgentRow) => {
    try {
      setError(null);
      const res = await apiRequest<AgentDetailResponse>(`/agents/${a.id}`);
      setSelectedDetail(res.data);
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to load agent details');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Agents"
        subtitle="Manage field riders, hub & zone assignments, availability, and delivery performance."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Agents' }]}
      />

      <ValidationAlert error={error} details={errorDetails} />

      <Card title="Add Delivery Agent">
        <form onSubmit={handleCreate} noValidate className="grid items-start gap-3 sm:grid-cols-5">
          <div>
            <input
              placeholder="Code (AGT-NCR-003)"
              aria-label="Agent code"
              value={agentCode}
              onChange={(e) => {
                setAgentCode(e.target.value);
                if (fieldErrors.agentCode) setFieldErrors((p) => ({ ...p, agentCode: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.agentCode))}
            />
            <FieldError message={fieldErrors.agentCode} />
          </div>

          <div>
            <input
              placeholder="Full Name"
              aria-label="Agent full name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.fullName))}
            />
            <FieldError message={fieldErrors.fullName} />
          </div>

          <div>
            <PhoneInput
              compact
              ariaLabel="Agent phone"
              value={phone}
              onChange={(val) => {
                setPhone(val);
                if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
              }}
              hasError={Boolean(fieldErrors.phone)}
            />
            <FieldError message={fieldErrors.phone} />
          </div>

          <div>
            <select
              aria-label="Linked User"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className={fieldInputClass(false)}
            >
              <option value="">Linked User (Optional)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {formatUserOptionLabel(u)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              aria-label="Assigned Hub"
              value={hubId}
              onChange={(e) => setHubId(e.target.value)}
              className={fieldInputClass(false)}
            >
              <option value="">Hub (Optional)</option>
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <input
              placeholder="Zone (e.g. Manhattan / Brooklyn)"
              aria-label="Zone name"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              className={fieldInputClass(false)}
            />
          </div>

          <div className="flex gap-2">
            <input
              placeholder="Vehicle"
              aria-label="Vehicle type"
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              className={fieldInputClass(false, 'flex-1')}
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937] disabled:opacity-60"
            >
              <Plus className="h-3.5 w-3.5" />
              {submitting ? 'Adding...' : 'Add'}
            </button>
          </div>
        </form>
      </Card>

      <Card title="Agent Roster & Performance">
        <div className="overflow-x-auto">
          {loading ? (
            <p className="py-8 text-center text-xs text-slate-500">Loading delivery agents...</p>
          ) : agents.length === 0 ? (
            <div className="py-10 text-center">
              <UserCheck className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">No Delivery Agents Yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Add your first field rider above to assign pickups and last-mile deliveries.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E3DC] uppercase text-slate-500">
                  <th className="py-2.5 pr-4">Agent</th>
                  <th className="py-2.5 pr-4">Zone / Vehicle</th>
                  <th className="py-2.5 pr-4">Performance</th>
                  <th className="py-2.5 pr-4">Availability</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E3DC]/60">
                {agents.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#111827]">{a.fullName}</p>
                      <p className="font-mono text-slate-500">
                        {a.agentCode} · {a.phone}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {a.hub ? `${a.hub.code} · ` : ''}
                      {a.zoneName ?? 'Unassigned'} · {a.vehicleType ?? '—'}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {a._count.assignments} active · {a._count.pods} PODs · {a._count.attempts}{' '}
                      attempts
                    </td>
                    <td className="py-3 pr-4">
                      <button type="button" onClick={() => void cycleAvailability(a)}>
                        <StatusBadge
                          label={a.availability}
                          tone={
                            a.availability === 'AVAILABLE'
                              ? 'success'
                              : a.availability === 'ON_ROUTE'
                                ? 'info'
                                : 'neutral'
                          }
                        />
                      </button>
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        label={a.isActive ? 'ACTIVE' : 'INACTIVE'}
                        tone={a.isActive ? 'success' : 'danger'}
                      />
                    </td>
                    <td className="py-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void viewAgentDetail(a)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3DC] px-2.5 py-1 font-medium text-[#111827] hover:bg-[#F3F1EC]"
                      >
                        <Eye className="h-3 w-3" />
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditAgent(a)}
                        title="Edit agent"
                        aria-label={`Edit ${a.fullName}`}
                        className="group relative inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3DC] text-[#111827] hover:bg-[#F3F1EC]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                          Edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleActive(a)}
                        className="rounded-lg border border-[#E6E3DC] px-2.5 py-1 font-medium text-[#111827] hover:bg-[#F3F1EC]"
                      >
                        {a.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!loading && total > 0 && (
          <Pagination
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={setLimit}
            itemLabel="agents"
          />
        )}
      </Card>

      {editingAgent && (
        <Card title={`Edit Agent — ${editingAgent.agentCode}`}>
          <form noValidate onSubmit={handleSaveEdit} className="grid gap-3 text-xs sm:grid-cols-3">
            <input
              required
              value={editFullName}
              onChange={(e) => setEditFullName(e.target.value)}
              placeholder="Full Name"
              className={fieldInputClass(false)}
            />
            <PhoneInput
              compact
              required
              ariaLabel="Edit agent phone"
              value={editPhone}
              onChange={setEditPhone}
            />
            <select
              aria-label="Edit linked user"
              value={editUserId}
              onChange={(e) => setEditUserId(e.target.value)}
              className={fieldInputClass(false)}
            >
              <option value="">No Linked User</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {formatUserOptionLabel(u)}
                </option>
              ))}
            </select>
            <select
              value={editHubId}
              onChange={(e) => setEditHubId(e.target.value)}
              className={fieldInputClass(false)}
            >
              <option value="">No Hub</option>
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.code} — {h.name}
                </option>
              ))}
            </select>
            <input
              value={editZoneName}
              onChange={(e) => setEditZoneName(e.target.value)}
              placeholder="Zone Name"
              className={fieldInputClass(false)}
            />
            <input
              value={editVehicleType}
              onChange={(e) => setEditVehicleType(e.target.value)}
              placeholder="Vehicle Type"
              className={fieldInputClass(false)}
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-lg bg-[#111827] px-4 py-2 font-semibold text-white"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingAgent(null)}
                className="rounded-lg border border-[#E6E3DC] px-3 py-2 font-medium"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      {selectedDetail && (
        <Card
          title={`Agent Performance & History — ${selectedDetail.fullName} (${selectedDetail.agentCode})`}
        >
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>
          <div className="mb-4 grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-lg border border-[#E6E3DC] bg-[#FAF9F7] p-3">
              <p className="text-slate-500">Completed Deliveries</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">
                {selectedDetail.performance.completedDeliveries}
              </p>
            </div>
            <div className="rounded-lg border border-[#E6E3DC] bg-[#FAF9F7] p-3">
              <p className="text-slate-500">Failed Attempts</p>
              <p className="mt-1 text-lg font-bold text-rose-700">
                {selectedDetail.performance.failedAttempts}
              </p>
            </div>
            <div className="rounded-lg border border-[#E6E3DC] bg-[#FAF9F7] p-3">
              <p className="text-slate-500">Assigned Hub / Zone</p>
              <p className="mt-1 font-semibold text-[#111827]">
                {selectedDetail.hub?.name ?? 'None'} · {selectedDetail.zoneName ?? 'None'}
              </p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 text-xs">
            <div>
              <h3 className="mb-2 font-semibold text-[#111827]">Assigned Shipments</h3>
              {selectedDetail.assignments.length === 0 ? (
                <p className="text-slate-500">No shipment assignments.</p>
              ) : (
                <ul className="divide-y divide-[#E6E3DC]">
                  {selectedDetail.assignments.map((as) => (
                    <li key={as.id} className="flex justify-between py-1.5">
                      <span>
                        <strong>{as.shipment?.trackingNumber ?? as.id}</strong> —{' '}
                        {as.shipment?.receiverName ?? ''} ({as.shipment?.destinationCity ?? ''})
                      </span>
                      <span className="font-medium text-slate-600">{as.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 font-semibold text-[#111827]">Delivery Attempt History</h3>
              {selectedDetail.attempts.length === 0 ? (
                <p className="text-slate-500">No delivery attempts recorded.</p>
              ) : (
                <ul className="divide-y divide-[#E6E3DC]">
                  {selectedDetail.attempts.map((att) => (
                    <li key={att.id} className="flex justify-between py-1.5">
                      <span>
                        Attempt #{att.attemptNumber}: <strong>{att.outcome}</strong>
                        {att.failureReason ? ` (${att.failureReason})` : ''}
                      </span>
                      <span className="text-slate-400">
                        {new Date(att.attemptedAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
