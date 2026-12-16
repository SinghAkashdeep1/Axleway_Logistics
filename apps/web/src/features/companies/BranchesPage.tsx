import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { StatusBadge } from '@logistics/ui';
import { Plus } from 'lucide-react';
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
import { apiRequest } from '@/lib/apiClient';

interface BranchRow {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  postalCode: string;
  phone: string | null;
  operatingHours: string | null;
  allowPickup: boolean;
  allowCod: boolean;
  isActive: boolean;
  _count: { hubs: number; roleAssignments: number; warehouses: number };
}

export function BranchesPage() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('New York');
  const [state, setState] = useState('New York');
  const [postalCode, setPostalCode] = useState('1200');
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'code' | 'name' | 'addressLine1' | 'city' | 'state' | 'postalCode', string>>
  >({});

  const {
    items: branches,
    total,
    page,
    limit,
    error: loadError,
    setPage,
    setLimit,
    reload: load,
  } = useBackendPagination<BranchRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: BranchRow[]; total: number }>(
      `/branches?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (loadError) setError(loadError);
  }, [loadError]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDetails([]);

    const errs: Partial<
      Record<'code' | 'name' | 'addressLine1' | 'city' | 'state' | 'postalCode', string>
    > = {};
    if (code.trim().length < 2) errs.code = 'Branch code is required (min 2 chars).';
    if (name.trim().length < 2) errs.name = 'Branch name is required.';
    if (addressLine1.trim().length < 3) errs.addressLine1 = 'Street address is required.';
    if (!city.trim()) errs.city = 'City is required.';
    if (!state.trim()) errs.state = 'State is required.';
    if (!postalCode.trim()) errs.postalCode = 'ZIP code is required.';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      await apiRequest('/branches', {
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
      const parsed = parseApiError(err, 'Branch creation failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const toggleStatus = async (b: BranchRow) => {
    await apiRequest(`/branches/${b.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !b.isActive }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branch Management"
        subtitle="Configure operational branches, contact info, pickup/COD rules, and associated hubs."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Branches' }]}
        backTo={{ label: 'Back to Dashboard', to: '/dashboard' }}
      />

      <ValidationAlert error={error} details={errorDetails} />

      <Card title="Create Branch">
        <form onSubmit={handleCreate} noValidate className="grid items-start gap-3 sm:grid-cols-3">
          <div>
            <input
              placeholder="Code (e.g. NCR-MKT-01)"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (fieldErrors.code) setFieldErrors((p) => ({ ...p, code: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.code), 'text-sm')}
            />
            <FieldError message={fieldErrors.code} />
          </div>
          <div>
            <input
              placeholder="Branch Name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.name), 'text-sm')}
            />
            <FieldError message={fieldErrors.name} />
          </div>
          <div>
            <input
              placeholder="Street Address"
              value={addressLine1}
              onChange={(e) => {
                setAddressLine1(e.target.value);
                if (fieldErrors.addressLine1)
                  setFieldErrors((p) => ({ ...p, addressLine1: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.addressLine1), 'text-sm')}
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
              className={fieldInputClass(Boolean(fieldErrors.city), 'text-sm')}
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
              className={fieldInputClass(Boolean(fieldErrors.state), 'text-sm')}
            />
            <FieldError message={fieldErrors.state} />
          </div>
          <div>
            <div className="flex gap-2">
              <input
                placeholder="Postal"
                value={postalCode}
                onChange={(e) => {
                  setPostalCode(e.target.value);
                  if (fieldErrors.postalCode)
                    setFieldErrors((p) => ({ ...p, postalCode: undefined }));
                }}
                className={fieldInputClass(Boolean(fieldErrors.postalCode), 'w-28 text-sm')}
              />
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1F2937]"
              >
                <Plus className="h-4 w-4" />
                Add Branch
              </button>
            </div>
            <FieldError message={fieldErrors.postalCode} />
          </div>
        </form>
      </Card>

      <GoogleMapCanvas
        title="Branch Network Map"
        subtitle="Geographic distribution of tenant branches and service capabilities"
        markers={useMemo<GoogleMapMarker[]>(
          () =>
            branches.map((b, idx) => {
              const coords = resolveLocationCoords({ city: b.city, state: b.state }, idx);
              return {
                id: b.id,
                lat: coords.lat,
                lng: coords.lng,
                title: `${b.name} (${b.code})`,
                subtitle: `${b.city}, ${b.state} · ${b.allowPickup ? 'Pickup' : 'No Pickup'} · ${b.allowCod ? 'COD' : 'No COD'}`,
                badge: b.isActive ? 'ACTIVE' : 'INACTIVE',
                color: b.isActive ? '#E8501C' : '#9CA3AF',
              };
            }),
          [branches],
        )}
        heightClassName="h-64"
      />

      <Card title="Branches">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE7E1] text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-4">Branch</th>
                <th className="py-2.5 pr-4">Location</th>
                <th className="py-2.5 pr-4">Capabilities</th>
                <th className="py-2.5 pr-4">Associations</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {branches.map((b) => (
                <tr key={b.id}>
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-[#111827]">{b.name}</p>
                    <p className="font-mono text-xs text-slate-500">{b.code}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {b.city}, {b.state} {b.postalCode}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {b.allowPickup ? 'Pickup' : 'No Pickup'} · {b.allowCod ? 'COD' : 'No COD'}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {b._count.hubs} hubs · {b._count.warehouses} warehouses ·{' '}
                    {b._count.roleAssignments} users
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge
                      label={b.isActive ? 'ACTIVE' : 'INACTIVE'}
                      tone={b.isActive ? 'success' : 'neutral'}
                    />
                  </td>
                  <td className="py-3">
                    <button
                      type="button"
                      onClick={() => void toggleStatus(b)}
                      className="rounded-md border border-[#EAE7E1] px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                    >
                      {b.isActive ? 'Deactivate' : 'Activate'}
                    </button>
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
          itemLabel="branches"
        />
      </Card>
    </div>
  );
}
