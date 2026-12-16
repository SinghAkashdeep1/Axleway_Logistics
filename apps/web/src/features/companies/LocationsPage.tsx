import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { StatusBadge } from '@logistics/ui';
import { PageHeader } from '@/components/layout/PageHeader';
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
  isActive: boolean;
}

interface WarehouseRow {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  capacitySqft: number | null;
  isActive: boolean;
}

export function LocationsPage() {
  const { hasPermission } = useAuth();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Newark');
  const [state, setState] = useState('New York');
  const [postalCode, setPostalCode] = useState('1704');
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'code' | 'name' | 'addressLine1' | 'city' | 'state' | 'postalCode', string>>
  >({});

  const {
    items: hubs,
    total: totalHubs,
    page: hubsPage,
    limit: hubsLimit,
    error: hubsError,
    setPage: setHubsPage,
    setLimit: setHubsLimit,
    reload: reloadHubs,
  } = useBackendPagination<HubRow>(async (nextPage, nextLimit) => {
    if (!hasPermission('hubs:view')) return { items: [], total: 0 };
    const res = await apiRequest<{ items: HubRow[]; total: number }>(
      `/hubs?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const {
    items: warehouses,
    total: totalWarehouses,
    page: warehousesPage,
    limit: warehousesLimit,
    error: warehousesError,
    setPage: setWarehousesPage,
    setLimit: setWarehousesLimit,
    reload: reloadWarehouses,
  } = useBackendPagination<WarehouseRow>(async (nextPage, nextLimit) => {
    if (!hasPermission('warehouses:view')) return { items: [], total: 0 };
    const res = await apiRequest<{ items: WarehouseRow[]; total: number }>(
      `/company/warehouses?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    const firstErr = hubsError ?? warehousesError;
    if (firstErr) setError(firstErr);
  }, [hubsError, warehousesError]);

  const load = useCallback(async () => {
    await Promise.all([reloadHubs(), reloadWarehouses()]);
  }, [reloadHubs, reloadWarehouses]);

  const createWarehouse = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDetails([]);
    const errs: Partial<
      Record<'code' | 'name' | 'addressLine1' | 'city' | 'state' | 'postalCode', string>
    > = {};
    if (code.trim().length < 2) errs.code = 'Warehouse code is required.';
    if (name.trim().length < 2) errs.name = 'Warehouse name is required.';
    if (addressLine1.trim().length < 3) errs.addressLine1 = 'Address is required.';
    if (!city.trim()) errs.city = 'City is required.';
    if (!state.trim()) errs.state = 'State is required.';
    if (!postalCode.trim()) errs.postalCode = 'ZIP code is required.';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      await apiRequest('/company/warehouses', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          addressLine1: addressLine1.trim(),
          city: city.trim(),
          state: state.trim(),
          postalCode: postalCode.trim(),
        }),
      });
      setCode('');
      setName('');
      setAddressLine1('');
      setFieldErrors({});
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Warehouse creation failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hubs & Warehouses"
        subtitle="View sorting hubs and manage fulfillment/cross-dock warehouses."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Hubs & Warehouses' }]}
        backTo={{ label: 'Back to Dashboard', to: '/dashboard' }}
      />

      <ValidationAlert error={error} details={errorDetails} />

      <GoogleMapCanvas
        title="Hubs & Warehouses Map"
        subtitle="Orange: Sorting Hubs · Navy: Fulfillment Warehouses"
        markers={useMemo<GoogleMapMarker[]>(
          () => [
            ...hubs.map((h, idx) => {
              const coords = resolveLocationCoords({ city: h.city, state: h.state }, idx);
              return {
                id: `hub-${h.id}`,
                lat: coords.lat,
                lng: coords.lng,
                title: `${h.name} (${h.code})`,
                subtitle: `Hub · ${h.city}, ${h.state}`,
                badge: h.isActive ? 'HUB ACTIVE' : 'HUB INACTIVE',
                color: h.isActive ? '#E8501C' : '#9CA3AF',
              };
            }),
            ...warehouses.map((w, idx) => {
              const coords = resolveLocationCoords({ city: w.city, state: w.state }, idx + 3);
              return {
                id: `wh-${w.id}`,
                lat: coords.lat,
                lng: coords.lng,
                title: `${w.name} (${w.code})`,
                subtitle: `Warehouse · ${w.city}, ${w.state}`,
                badge: w.isActive ? 'WH ACTIVE' : 'WH INACTIVE',
                color: w.isActive ? '#1E3A8A' : '#9CA3AF',
              };
            }),
          ],
          [hubs, warehouses],
        )}
        heightClassName="h-64"
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Sorting Hubs & Gateways">
          <div className="space-y-3">
            {hubs.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-lg border border-[#EAE7E1] p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#111827]">{h.name}</p>
                  <p className="text-slate-500">
                    {h.code} · {h.hubType} · {h.city}, {h.state}
                  </p>
                </div>
                <StatusBadge
                  label={h.isActive ? 'ACTIVE' : 'INACTIVE'}
                  tone={h.isActive ? 'success' : 'neutral'}
                />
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

        <Card title="Warehouses">
          <form
            onSubmit={createWarehouse}
            noValidate
            className="mb-4 grid items-start gap-2 sm:grid-cols-2"
          >
            <div>
              <input
                placeholder="Code (WH-CEB-01)"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (fieldErrors.code) setFieldErrors((p) => ({ ...p, code: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.code))}
              />
              <FieldError message={fieldErrors.code} />
            </div>
            <div>
              <input
                placeholder="Warehouse Name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.name))}
              />
              <FieldError message={fieldErrors.name} />
            </div>
            <div className="sm:col-span-2">
              <input
                placeholder="Address"
                value={addressLine1}
                onChange={(e) => {
                  setAddressLine1(e.target.value);
                  if (fieldErrors.addressLine1)
                    setFieldErrors((p) => ({ ...p, addressLine1: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.addressLine1))}
              />
              <FieldError message={fieldErrors.addressLine1} />
            </div>
            <div>
              <input
                placeholder="City"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (fieldErrors.city) setFieldErrors((p) => ({ ...p, city: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.city))}
              />
              <FieldError message={fieldErrors.city} />
            </div>
            <div>
              <input
                placeholder="State"
                value={state}
                onChange={(e) => {
                  setState(e.target.value);
                  if (fieldErrors.state) setFieldErrors((p) => ({ ...p, state: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.state))}
              />
              <FieldError message={fieldErrors.state} />
            </div>
            <div>
              <input
                placeholder="Postal Code"
                value={postalCode}
                onChange={(e) => {
                  setPostalCode(e.target.value);
                  if (fieldErrors.postalCode)
                    setFieldErrors((p) => ({ ...p, postalCode: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.postalCode))}
              />
              <FieldError message={fieldErrors.postalCode} />
            </div>
            <button
              type="submit"
              className="rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              Add Warehouse
            </button>
          </form>

          <div className="space-y-2">
            {warehouses.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-lg border border-[#EAE7E1] p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#111827]">{w.name}</p>
                  <p className="text-slate-500">
                    {w.code} · {w.city}, {w.state}
                  </p>
                </div>
                <StatusBadge
                  label={w.isActive ? 'ACTIVE' : 'INACTIVE'}
                  tone={w.isActive ? 'success' : 'neutral'}
                />
              </div>
            ))}
          </div>
          <Pagination
            page={warehousesPage}
            limit={warehousesLimit}
            total={totalWarehouses}
            onPageChange={setWarehousesPage}
            onLimitChange={setWarehousesLimit}
            itemLabel="warehouses"
          />
        </Card>
      </div>
    </div>
  );
}
