import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { StatusBadge } from '@logistics/ui';
import { isValidInternationalPhone } from '@logistics/validation';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useBannerToasts } from '@/components/feedback/ToastContext';
import { GoogleMapCanvas, type GoogleMapMarker } from '@/components/maps/LazyGoogleMapCanvas';
import { resolveLocationCoords } from '@/components/maps/googleMapsLoader';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { useBackendPagination } from '@/hooks/usePagination';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

interface PickupRow {
  id: string;
  pickupRef: string;
  customerName: string;
  contactPhone: string;
  pickupAddress: string;
  city: string;
  status: string;
  scheduledAt: string | null;
  assignedAgent?: { id: string; fullName: string; agentCode: string } | null;
}

interface AgentOption {
  id: string;
  fullName: string;
  agentCode: string;
}

export function PickupsPage() {
  const { hasPermission } = useAuth();
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [contactPhone, setContactPhone] = useState('+1 (212) ');
  const [pickupAddress, setPickupAddress] = useState('');
  const [city, setCity] = useState('New York');
  const [state, setState] = useState('New York');
  const [postalCode, setPostalCode] = useState('10001');
  const [scheduledAt, setScheduledAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  useBannerToasts(error, setError);

  // Schedule & Fail custom modal state
  const [scheduleTarget, setScheduleTarget] = useState<PickupRow | null>(null);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);

  const [failTarget, setFailTarget] = useState<PickupRow | null>(null);
  const [failReason, setFailReason] = useState('');
  const [failError, setFailError] = useState<string | null>(null);
  const [failSubmitting, setFailSubmitting] = useState(false);

  const {
    items: pickups,
    total,
    page,
    limit,
    setPage,
    setLimit,
    reload: loadPickups,
  } = useBackendPagination<PickupRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: PickupRow[]; total: number }>(
      `/pickups?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (!hasPermission('agents:view')) return;
    apiRequest<AgentOption[]>('/agents')
      .then((aRes) => setAgents(aRes.data ?? []))
      .catch(() => {});
  }, [hasPermission]);

  const load = useCallback(async () => {
    await loadPickups();
  }, [loadPickups]);

  const createPickup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!customerName.trim()) {
      setError('Customer name is required.');
      return;
    }
    if (!isValidInternationalPhone(contactPhone)) {
      setError('Enter a valid contact phone number for the selected country.');
      return;
    }
    if (!pickupAddress.trim()) {
      setError('Pickup address is required.');
      return;
    }
    if (!city.trim() || !state.trim() || !postalCode.trim()) {
      setError('City, state, and postal code are required.');
      return;
    }
    try {
      await apiRequest('/pickups', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          contactPhone,
          pickupAddress,
          city,
          state,
          postalCode,
          ...(scheduledAt ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
        }),
      });
      setCustomerName('');
      setPickupAddress('');
      setScheduledAt('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Pickup creation failed');
    }
  };

  const assignAgent = async (pickupId: string, agentId: string) => {
    if (!agentId) return;
    await apiRequest(`/pickups/${pickupId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ agentId }),
    });
    await load();
  };

  const confirmPickup = async (pickupId: string) => {
    await apiRequest(`/pickups/${pickupId}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ idempotencyKey: `web-pu-confirm-${pickupId}` }),
    });
    await load();
  };

  const openScheduleModal = (pickup: PickupRow) => {
    setScheduleTarget(pickup);
    setScheduleError(null);
    if (pickup.scheduledAt) {
      const d = new Date(pickup.scheduledAt);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setScheduleDateTime(local);
    } else {
      setScheduleDateTime('');
    }
  };

  const handleScheduleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    if (!scheduleDateTime) {
      setScheduleError('Please select a scheduled date and time.');
      return;
    }
    const parsed = new Date(scheduleDateTime);
    if (Number.isNaN(parsed.getTime())) {
      setScheduleError('Invalid date/time format.');
      return;
    }
    setScheduleSubmitting(true);
    setScheduleError(null);
    try {
      await apiRequest(`/pickups/${scheduleTarget.id}/schedule`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduledAt: parsed.toISOString() }),
      });
      setScheduleTarget(null);
      setScheduleDateTime('');
      await load();
    } catch (err) {
      setScheduleError(err instanceof ApiClientError ? err.message : 'Failed to schedule pickup');
    } finally {
      setScheduleSubmitting(false);
    }
  };

  const openFailModal = (pickup: PickupRow) => {
    setFailTarget(pickup);
    setFailReason('');
    setFailError(null);
  };

  const handleFailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!failTarget) return;
    if (failReason.trim().length < 3) {
      setFailError('Please enter a failure reason (at least 3 characters).');
      return;
    }
    setFailSubmitting(true);
    setFailError(null);
    try {
      await apiRequest(`/pickups/${failTarget.id}/fail`, {
        method: 'POST',
        body: JSON.stringify({ reason: failReason.trim() }),
      });
      setFailTarget(null);
      setFailReason('');
      await load();
    } catch (err) {
      setFailError(err instanceof ApiClientError ? err.message : 'Failed to mark pickup failed');
    } finally {
      setFailSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pickup Requests"
        subtitle="Create, schedule, assign agents, and confirm or record pickup failures."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Pickups' }]}
      />

      <Card title="Create Pickup Request">
        <form noValidate onSubmit={createPickup} className="grid gap-3 sm:grid-cols-3">
          <input
            required
            placeholder="Customer Name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
          />
          <PhoneInput
            compact
            required
            ariaLabel="Contact Phone"
            value={contactPhone}
            onChange={setContactPhone}
          />
          <input
            required
            placeholder="Pickup Address"
            value={pickupAddress}
            onChange={(e) => setPickupAddress(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="City"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="State"
            value={state}
            onChange={(e) => setState(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="Postal"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
                Scheduled Time:
              </label>
              <input
                type="datetime-local"
                title="Scheduled Pickup Time"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              <Plus className="h-3.5 w-3.5" /> Request Pickup
            </button>
          </div>
        </form>
      </Card>

      <GoogleMapCanvas
        title="Pickup Dispatch Map"
        subtitle="Pickup locations color-coded by status (Orange: Pending, Green: Confirmed, Red: Failed)"
        markers={useMemo<GoogleMapMarker[]>(
          () =>
            pickups.map((p, idx) => {
              const coords = resolveLocationCoords({ city: p.city }, idx);
              return {
                id: p.id,
                lat: coords.lat,
                lng: coords.lng,
                title: `${p.pickupRef} · ${p.customerName}`,
                subtitle: `${p.pickupAddress}, ${p.city}${p.assignedAgent ? ` · Agent: ${p.assignedAgent.fullName}` : ''}`,
                badge: p.status,
                color:
                  p.status === 'CONFIRMED'
                    ? '#10B981'
                    : p.status === 'FAILED'
                      ? '#EF4444'
                      : '#E8501C',
              };
            }),
          [pickups],
        )}
        heightClassName="h-60"
      />

      <Card title="Pickup Queue">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#EAE7E1] uppercase text-slate-500">
                <th className="py-2.5 pr-4">Ref</th>
                <th className="py-2.5 pr-4">Customer & Address</th>
                <th className="py-2.5 pr-4">Assigned Agent</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {pickups.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-4 font-mono font-semibold text-[#111827]">{p.pickupRef}</td>
                  <td className="py-3 pr-4">
                    <p className="font-semibold">{p.customerName}</p>
                    <p className="text-slate-500">
                      {p.pickupAddress}, {p.city}
                    </p>
                    {p.scheduledAt && (
                      <p className="text-[11px] text-slate-400">
                        Scheduled: {new Date(p.scheduledAt).toLocaleString()}
                      </p>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      value={p.assignedAgent?.id ?? ''}
                      onChange={(e) => void assignAgent(p.id, e.target.value)}
                      className="rounded border border-[#EAE7E1] bg-white px-2 py-1"
                    >
                      <option value="">-- Assign Agent --</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName} ({a.agentCode})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge
                      label={p.status}
                      tone={
                        p.status === 'CONFIRMED'
                          ? 'success'
                          : p.status === 'FAILED'
                            ? 'danger'
                            : 'info'
                      }
                    />
                  </td>
                  <td className="py-3">
                    {p.status !== 'CONFIRMED' && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => openScheduleModal(p)}
                          className="rounded border border-[#EAE7E1] px-2 py-1 font-medium hover:bg-slate-50"
                        >
                          Schedule
                        </button>
                        <button
                          type="button"
                          onClick={() => void confirmPickup(p.id)}
                          className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          Confirm
                        </button>
                        {p.status !== 'FAILED' && (
                          <button
                            type="button"
                            onClick={() => openFailModal(p)}
                            className="rounded border border-rose-200 bg-rose-50 px-2 py-1 font-medium text-rose-700 hover:bg-rose-100"
                          >
                            Fail
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          limit={limit}
          total={total}
          onPageChange={setPage}
          onLimitChange={setLimit}
          itemLabel="pickups"
        />
      </Card>

      {scheduleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-pickup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[20px] border border-[#EAE7E1] bg-white p-6 shadow-2xl">
            <h2 id="schedule-pickup-title" className="text-base font-bold text-[#111827]">
              Schedule Pickup — {scheduleTarget.pickupRef}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {scheduleTarget.customerName} · {scheduleTarget.city}
            </p>
            <form noValidate onSubmit={handleScheduleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="schedule-pickup-datetime"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Scheduled Date &amp; Time
                </label>
                <input
                  id="schedule-pickup-datetime"
                  type="datetime-local"
                  value={scheduleDateTime}
                  onChange={(e) => {
                    setScheduleDateTime(e.target.value);
                    if (scheduleError) setScheduleError(null);
                  }}
                  className="w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:outline-none"
                />
                {scheduleError && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{scheduleError}</p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleTarget(null)}
                  disabled={scheduleSubmitting}
                  className="rounded-full border border-[#EAE7E1] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={scheduleSubmitting}
                  className="rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(232,80,28,0.22)] hover:opacity-95 disabled:opacity-60"
                >
                  {scheduleSubmitting ? 'Saving...' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {failTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fail-pickup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[20px] border border-[#EAE7E1] bg-white p-6 shadow-2xl">
            <h2 id="fail-pickup-title" className="text-base font-bold text-[#111827]">
              Record Failed Pickup — {failTarget.pickupRef}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {failTarget.customerName} · {failTarget.city}
            </p>
            <form noValidate onSubmit={handleFailSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="fail-pickup-reason"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Failure Reason (min 3 characters)
                </label>
                <textarea
                  id="fail-pickup-reason"
                  rows={3}
                  placeholder="e.g. Shipper unavailable at pickup address"
                  value={failReason}
                  onChange={(e) => {
                    setFailReason(e.target.value);
                    if (failError) setFailError(null);
                  }}
                  className="w-full rounded-lg border border-[#EAE7E1] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:outline-none"
                />
                {failError && (
                  <p className="mt-1 text-xs font-medium text-rose-600">{failError}</p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFailTarget(null)}
                  disabled={failSubmitting}
                  className="rounded-full border border-[#EAE7E1] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={failSubmitting}
                  className="rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {failSubmitting ? 'Submitting...' : 'Mark Pickup Failed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
