import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { StatusBadge } from '@logistics/ui';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useBannerToasts } from '@/components/feedback/ToastContext';
import { GoogleMapCanvas, type GoogleMapMarker } from '@/components/maps/LazyGoogleMapCanvas';
import { resolveLocationCoords } from '@/components/maps/googleMapsLoader';
import { Card } from '@/components/ui/Card';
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

interface HubRow {
  id: string;
  code: string;
  name: string;
  hubType: string;
  city: string;
  state: string;
  capacityParcels: number | null;
  isActive: boolean;
}

interface HubDetail extends HubRow {
  staff: Array<{ id: string; user: { firstName: string; lastName: string; email: string } }>;
  transfers: Array<{
    id: string;
    actionType: string;
    notes: string | null;
    occurredAt: string;
    fromHub?: { code: string } | null;
    toHub?: { code: string } | null;
  }>;
}

interface ShipmentOption {
  id: string;
  trackingNumber: string;
  status: string;
}

export function HubsPage() {
  const { hasPermission } = useAuth();
  const [selectedHub, setSelectedHub] = useState<HubDetail | null>(null);
  const [shipments, setShipments] = useState<ShipmentOption[]>([]);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [hubType, setHubType] = useState<'SORTING_CENTER' | 'GATEWAY' | 'PORT_FACILITY' | 'LAST_MILE_DEPOT'>('SORTING_CENTER');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Dallas');
  const [state, setState] = useState('Texas');
  const [postalCode, setPostalCode] = useState('8000');

  const [opShipmentId, setOpShipmentId] = useState('');
  const [opAction, setOpAction] = useState<'RECEIVE' | 'SCAN' | 'DISPATCH' | 'TRANSFER'>('RECEIVE');
  const [opToHubId, setOpToHubId] = useState('');
  const [opNotes, setOpNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [hubErrors, setHubErrors] = useState<
    Partial<Record<'code' | 'name' | 'addressLine1' | 'city' | 'state' | 'postalCode', string>>
  >({});
  const [notice, setNotice] = useState<string | null>(null);
  useBannerToasts(undefined, undefined, notice, setNotice);

  const {
    items: hubs,
    total: totalHubs,
    page: hubsPage,
    limit: hubsLimit,
    setPage: setHubsPage,
    setLimit: setHubsLimit,
    reload: reloadHubs,
  } = useBackendPagination<HubRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: HubRow[]; total: number }>(
      `/hubs?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (!hasPermission('shipments:view')) return;
    apiRequest<{ items: ShipmentOption[] }>('/shipments?limit=50')
      .then((sRes) => {
        const list = sRes.data?.items ?? [];
        setShipments(list);
        if (list[0] && !opShipmentId) setOpShipmentId(list[0].id);
      })
      .catch(() => { });
  }, [hasPermission, opShipmentId]);

  const load = useCallback(async () => {
    await reloadHubs();
  }, [reloadHubs]);

  const inspectHub = async (hubId: string) => {
    const res = await apiRequest<HubDetail>(`/hubs/${hubId}`);
    setSelectedHub(res.data);
  };

  const createHub = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const errs: Partial<
      Record<'code' | 'name' | 'addressLine1' | 'city' | 'state' | 'postalCode', string>
    > = {};
    if (code.trim().length < 2) errs.code = 'Hub code is required (e.g. HUB-DFW-01).';
    if (name.trim().length < 2) errs.name = 'Hub name is required.';
    if (addressLine1.trim().length < 3) errs.addressLine1 = 'Street address is required.';
    if (!city.trim()) errs.city = 'City is required.';
    if (!state.trim()) errs.state = 'State is required.';
    if (!postalCode.trim()) errs.postalCode = 'ZIP code is required.';
    setHubErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      await apiRequest('/hubs', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          hubType,
          addressLine1: addressLine1.trim(),
          city: city.trim(),
          state: state.trim(),
          postalCode: postalCode.trim(),
          capacityParcels: 15000,
        }),
      });
      setCode('');
      setName('');
      setAddressLine1('');
      setHubErrors({});
      setErrorDetails([]);
      setNotice('Hub created.');
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Hub creation failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const toggleHubActive = async (h: HubRow) => {
    try {
      await apiRequest(`/hubs/${h.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !h.isActive }),
      });
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to update hub status');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const executeOperation = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedHub) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/hubs/${selectedHub.id}/operations`, {
        method: 'POST',
        body: JSON.stringify({
          shipmentId: opShipmentId,
          actionType: opAction,
          toHubId: opAction === 'TRANSFER' ? opToHubId : undefined,
          notes: opNotes || undefined,
        }),
      });
      setOpNotes('');
      setNotice(`Hub operation ${opAction} recorded.`);
      await inspectHub(selectedHub.id);
    } catch (err) {
      const parsed = parseApiError(err, 'Hub operation failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hubs & Facility Operations"
        subtitle="Manage sorting centers, capacity, staff assignments, and shipment receiving/dispatch/transfers."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Hubs' }]}
      />

      <ValidationAlert error={error} details={errorDetails} />

      <Card title="Create Hub">
        <form onSubmit={createHub} noValidate className="grid items-start gap-3 sm:grid-cols-3">
          <div>
            <input
              placeholder="Code (HUB-DVO-01)"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (hubErrors.code) setHubErrors((p) => ({ ...p, code: undefined }));
              }}
              className={fieldInputClass(Boolean(hubErrors.code))}
            />
            <FieldError message={hubErrors.code} />
          </div>
          <div>
            <input
              placeholder="Hub Name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (hubErrors.name) setHubErrors((p) => ({ ...p, name: undefined }));
              }}
              className={fieldInputClass(Boolean(hubErrors.name))}
            />
            <FieldError message={hubErrors.name} />
          </div>
          <div>
            <input
              placeholder="Street Address"
              value={addressLine1}
              onChange={(e) => {
                setAddressLine1(e.target.value);
                if (hubErrors.addressLine1)
                  setHubErrors((p) => ({ ...p, addressLine1: undefined }));
              }}
              className={fieldInputClass(Boolean(hubErrors.addressLine1))}
            />
            <FieldError message={hubErrors.addressLine1} />
          </div>
          <div>
            <input
              placeholder="City"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                if (hubErrors.city) setHubErrors((p) => ({ ...p, city: undefined }));
              }}
              className={fieldInputClass(Boolean(hubErrors.city))}
            />
            <FieldError message={hubErrors.city} />
          </div>
          <div>
            <input
              placeholder="State"
              value={state}
              onChange={(e) => {
                setState(e.target.value);
                if (hubErrors.state) setHubErrors((p) => ({ ...p, state: undefined }));
              }}
              className={fieldInputClass(Boolean(hubErrors.state))}
            />
            <FieldError message={hubErrors.state} />
          </div>
          <div>
            <input
              placeholder="Postal"
              value={postalCode}
              onChange={(e) => {
                setPostalCode(e.target.value);
                if (hubErrors.postalCode) setHubErrors((p) => ({ ...p, postalCode: undefined }));
              }}
              className={fieldInputClass(Boolean(hubErrors.postalCode))}
            />
            <FieldError message={hubErrors.postalCode} />
          </div>
          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-[240px] flex-1 sm:flex-initial">
              <label htmlFor="create-hub-type" className="shrink-0 text-xs font-medium text-slate-600">
                Hub Type:
              </label>
              <select
                id="create-hub-type"
                value={hubType}
                onChange={(e) =>
                  setHubType(
                    e.target.value as
                    | 'SORTING_CENTER'
                    | 'GATEWAY'
                    | 'PORT_FACILITY'
                    | 'LAST_MILE_DEPOT',
                  )
                }
                aria-label="Hub Type"
                className={fieldInputClass(false, 'min-w-[200px] sm:w-56')}
              >
                <option value="SORTING_CENTER">SORTING_CENTER</option>
                <option value="GATEWAY">GATEWAY</option>
                <option value="PORT_FACILITY">PORT_FACILITY</option>
                <option value="LAST_MILE_DEPOT">LAST_MILE_DEPOT</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Hub
            </button>
          </div>
        </form>
      </Card>

      <GoogleMapCanvas
        title="Hub Locations Map"
        subtitle="Click any hub marker to inspect staff, transfers, and hub operations."
        markers={useMemo<GoogleMapMarker[]>(
          () =>
            hubs.map((h, idx) => {
              const coords = resolveLocationCoords({ city: h.city, state: h.state }, idx);
              return {
                id: h.id,
                lat: coords.lat,
                lng: coords.lng,
                title: `${h.name} (${h.code})`,
                subtitle: `${h.city}, ${h.state} · Capacity: ${h.capacityParcels ?? '—'}`,
                badge: h.isActive ? 'ACTIVE' : 'INACTIVE',
                color: h.isActive ? '#E8501C' : '#9CA3AF',
              };
            }),
          [hubs],
        )}
        heightClassName="h-64"
        onMarkerClick={(m) => void inspectHub(m.id)}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Configured Hubs">
          <div className="space-y-2 text-xs">
            {hubs.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-lg border border-[#EAE7E1] p-3"
              >
                <div>
                  <p className="font-semibold text-[#111827]">
                    {h.name} ({h.code})
                  </p>
                  <p className="text-slate-500">
                    {h.city}, {h.state} · Capacity: {h.capacityParcels ?? '—'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={h.isActive ? 'ACTIVE' : 'INACTIVE'}
                    tone={h.isActive ? 'success' : 'neutral'}
                  />
                  <button
                    type="button"
                    onClick={() => void toggleHubActive(h)}
                    className="rounded border border-[#EAE7E1] px-2 py-1 font-medium hover:bg-slate-50"
                  >
                    {h.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void inspectHub(h.id)}
                    className="rounded border border-[#EAE7E1] px-2.5 py-1 font-medium hover:bg-slate-50"
                  >
                    Operate
                  </button>
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={hubsPage}
            limit={hubsLimit}
            total={totalHubs}
            onPageChange={setHubsPage}
            onLimitChange={setHubsLimit}
            itemLabel="hubs"
          />
        </Card>

        {selectedHub && (
          <Card title={`Hub Operations — ${selectedHub.name}`}>
            <form noValidate onSubmit={executeOperation} className="space-y-3 text-xs">
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={opShipmentId}
                  onChange={(e) => setOpShipmentId(e.target.value)}
                  className="rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-2"
                >
                  {shipments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.trackingNumber} ({s.status})
                    </option>
                  ))}
                </select>
                <select
                  value={opAction}
                  onChange={(e) => setOpAction(e.target.value as typeof opAction)}
                  className="rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-2"
                >
                  <option value="RECEIVE">RECEIVE at Hub</option>
                  <option value="SCAN">SCAN at Hub</option>
                  <option value="DISPATCH">DISPATCH from Hub</option>
                  <option value="TRANSFER">TRANSFER to Hub</option>
                </select>
              </div>
              {opAction === 'TRANSFER' && (
                <select
                  required
                  value={opToHubId}
                  onChange={(e) => setOpToHubId(e.target.value)}
                  className="w-full rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-2"
                >
                  <option value="">-- Select Destination Hub --</option>
                  {hubs
                    .filter((h) => h.id !== selectedHub.id)
                    .map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.code})
                      </option>
                    ))}
                </select>
              )}
              <input
                placeholder="Operation notes"
                value={opNotes}
                onChange={(e) => setOpNotes(e.target.value)}
                className="w-full rounded-lg border border-[#EAE7E1] px-3 py-2"
              />
              <button
                type="submit"
                className="rounded-full bg-[#111827] px-4 py-2 font-semibold text-white"
              >
                Execute Hub Scan / Transfer
              </button>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4 text-xs">
              <p className="font-semibold text-[#111827]">
                Assigned Staff ({selectedHub.staff?.length ?? 0})
              </p>
              {!selectedHub.staff || selectedHub.staff.length === 0 ? (
                <p className="mt-1 text-slate-500">No staff restricted to this hub.</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {selectedHub.staff.map((st) => (
                    <li key={st.id} className="text-slate-600">
                      {st.user.firstName} {st.user.lastName} ({st.user.email})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4 text-xs">
              <p className="font-semibold text-[#111827]">Recent Facility Transfers & Scans</p>
              <ul className="mt-2 space-y-1.5">
                {selectedHub.transfers.map((t) => (
                  <li key={t.id} className="flex justify-between text-slate-600">
                    <span>
                      <strong>{t.actionType}</strong> {t.toHub ? `→ ${t.toHub.code}` : ''}{' '}
                      {t.notes ? `(${t.notes})` : ''}
                    </span>
                    <span className="text-slate-400">
                      {new Date(t.occurredAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
