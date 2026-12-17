import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { StatusBadge } from '@logistics/ui';
import { PageHeader } from '@/components/layout/PageHeader';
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

interface FleetDashboardData {
  kpis: {
    totalVehicles: number;
    availableVehicles: number;
    assignedVehicles: number;
    unavailableVehicles: number;
    maintenanceVehicles: number;
  };
  recentTrips: Array<{
    id: string;
    driverName: string;
    status: string;
    startedAt: string | null;
    vehicle: { registrationNumber: string; vehicleType: string };
    route?: { code: string; name: string } | null;
  }>;
}

interface VehicleRow {
  id: string;
  registrationNumber: string;
  vehicleType: string;
  capacityLbs: string;
  availability: string;
  maintenanceStatus: string;
  assignedDriverName: string | null;
  assignedRoute?: { code: string; name: string } | null;
}

export function FleetPage() {
  const [dashboard, setDashboard] = useState<FleetDashboardData | null>(null);
  const [regNumber, setRegNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('6W Closed Van');
  const [capacityLbs, setCapacityLbs] = useState('10000');
  const [driverName, setDriverName] = useState('');
  const [routeId, setRouteId] = useState('');
  const [routes, setRoutes] = useState<Array<{ id: string; code: string; name: string }>>([]);

  // Edit vehicle state
  const [editingVehicle, setEditingVehicle] = useState<VehicleRow | null>(null);
  const [editDriverName, setEditDriverName] = useState('');
  const [editRouteId, setEditRouteId] = useState('');
  const [editCapacityLbs, setEditCapacityLbs] = useState('');

  // Dispatch trip state
  const [tripVehicleId, setTripVehicleId] = useState('');
  const [tripRouteId, setTripRouteId] = useState('');
  const [tripDriverName, setTripDriverName] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'regNumber' | 'vehicleType' | 'capacityLbs', string>>
  >({});

  const {
    items: vehicles,
    total: totalVehicles,
    page: vehiclesPage,
    limit: vehiclesLimit,
    setPage: setVehiclesPage,
    setLimit: setVehiclesLimit,
    reload: reloadVehicles,
  } = useBackendPagination<VehicleRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: VehicleRow[]; total: number }>(
      `/fleet/vehicles?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (vehicles[0] && !tripVehicleId) {
      setTripVehicleId(vehicles[0].id);
    }
  }, [vehicles, tripVehicleId]);

  const load = useCallback(async () => {
    const [dRes, rRes] = await Promise.all([
      apiRequest<FleetDashboardData>('/fleet/dashboard'),
      apiRequest<Array<{ id: string; code: string; name: string }>>('/zones/routes').catch(() => ({
        data: [],
      })),
      reloadVehicles(),
    ]);
    setDashboard(dRes.data);
    setRoutes(rRes.data ?? []);
  }, [reloadVehicles]);

  useEffect(() => {
    void load();
  }, [load]);

  const createVehicle = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDetails([]);
    const errs: Partial<Record<'regNumber' | 'vehicleType' | 'capacityLbs', string>> = {};
    if (regNumber.trim().length < 2) errs.regNumber = 'Plate / registration number is required.';
    if (vehicleType.trim().length < 2) errs.vehicleType = 'Vehicle type is required.';
    if (!capacityLbs || Number(capacityLbs) <= 0) errs.capacityLbs = 'Capacity must be > 0 lbs.';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      await apiRequest('/fleet/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          registrationNumber: regNumber.trim().toUpperCase(),
          vehicleType: vehicleType.trim(),
          capacityLbs: Number(capacityLbs),
          assignedDriverName: driverName.trim() || undefined,
          assignedRouteId: routeId || undefined,
        }),
      });
      setRegNumber('');
      setDriverName('');
      setRouteId('');
      setFieldErrors({});
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Vehicle creation failed');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const setMaintenance = async (v: VehicleRow) => {
    const nextAvail = v.availability === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE';
    const nextMaint = nextAvail === 'MAINTENANCE' ? 'IN_SERVICE' : 'OK';
    await apiRequest(`/fleet/vehicles/${v.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ availability: nextAvail, maintenanceStatus: nextMaint }),
    });
    await load();
  };

  const openEditVehicle = (v: VehicleRow) => {
    setEditingVehicle(v);
    setEditDriverName(v.assignedDriverName ?? '');
    setEditRouteId('');
    setEditCapacityLbs(String(v.capacityLbs));
  };

  const saveEditVehicle = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    try {
      await apiRequest(`/fleet/vehicles/${editingVehicle.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedDriverName: editDriverName.trim() || undefined,
          assignedRouteId: editRouteId || undefined,
          capacityLbs: Number(editCapacityLbs),
        }),
      });
      setEditingVehicle(null);
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to update vehicle');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const dispatchTrip = async (e: FormEvent) => {
    e.preventDefault();
    if (!tripVehicleId || !tripDriverName.trim()) return;
    try {
      await apiRequest('/fleet/trips', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: tripVehicleId,
          routeId: tripRouteId || undefined,
          driverName: tripDriverName.trim(),
        }),
      });
      setTripDriverName('');
      await load();
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to dispatch trip');
      setError(parsed.summary);
      setErrorDetails(parsed.details);
    }
  };

  const kpis = dashboard?.kpis;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fleet Management & Dashboard"
        subtitle="Track vehicle roster, capacity, maintenance status, driver allocation, and linehaul trips."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Fleet' }]}
      />

      {kpis && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card title="Total Vehicles">
            <p className="text-2xl font-bold text-[#111827]">{kpis.totalVehicles}</p>
          </Card>
          <Card title="Available">
            <p className="text-2xl font-bold text-emerald-700">{kpis.availableVehicles}</p>
          </Card>
          <Card title="Assigned">
            <p className="text-2xl font-bold text-[#D95B26]">{kpis.assignedVehicles}</p>
          </Card>
          <Card title="Unavailable">
            <p className="text-2xl font-bold text-slate-600">{kpis.unavailableVehicles}</p>
          </Card>
          <Card title="Maintenance">
            <p className="text-2xl font-bold text-amber-700">{kpis.maintenanceVehicles}</p>
          </Card>
        </div>
      )}

      <ValidationAlert error={error} details={errorDetails} />

      <Card title="Register Vehicle">
        <form onSubmit={createVehicle} noValidate className="grid items-start gap-3 sm:grid-cols-4">
          <div>
            <input
              placeholder="Plate / Reg # (e.g. NGA-2041)"
              value={regNumber}
              onChange={(e) => {
                setRegNumber(e.target.value);
                if (fieldErrors.regNumber) setFieldErrors((p) => ({ ...p, regNumber: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.regNumber))}
            />
            <FieldError message={fieldErrors.regNumber} />
          </div>
          <div>
            <input
              placeholder="Vehicle Type"
              value={vehicleType}
              onChange={(e) => {
                setVehicleType(e.target.value);
                if (fieldErrors.vehicleType)
                  setFieldErrors((p) => ({ ...p, vehicleType: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.vehicleType))}
            />
            <FieldError message={fieldErrors.vehicleType} />
          </div>
          <div>
            <input
              type="number"
              placeholder="Capacity (lbs)"
              value={capacityLbs}
              onChange={(e) => {
                setCapacityLbs(e.target.value);
                if (fieldErrors.capacityLbs)
                  setFieldErrors((p) => ({ ...p, capacityLbs: undefined }));
              }}
              className={fieldInputClass(Boolean(fieldErrors.capacityLbs))}
            />
            <FieldError message={fieldErrors.capacityLbs} />
          </div>
          <div className="flex gap-2">
            <input
              placeholder="Driver Name"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              className={fieldInputClass(false, 'flex-1')}
            />
            <select
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className={fieldInputClass(false, 'flex-1')}
            >
              <option value="">Route (Optional)</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              Add
            </button>
          </div>
        </form>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Vehicle Roster" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE7E1] uppercase text-slate-500">
                  <th className="py-2 pr-4">Registration</th>
                  <th className="py-2 pr-4">Type / Capacity</th>
                  <th className="py-2 pr-4">Driver / Route</th>
                  <th className="py-2 pr-4">Availability</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="py-3 pr-4 font-mono font-semibold text-[#111827]">
                      {v.registrationNumber}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {v.vehicleType} · {v.capacityLbs} lbs
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {v.assignedDriverName ?? 'Unassigned'} · {v.assignedRoute?.code ?? 'No route'}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge
                        label={`${v.availability} (${v.maintenanceStatus})`}
                        tone={
                          v.availability === 'AVAILABLE'
                            ? 'success'
                            : v.availability === 'MAINTENANCE'
                              ? 'warning'
                              : 'info'
                        }
                      />
                    </td>
                    <td className="py-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditVehicle(v)}
                        className="rounded border border-[#EAE7E1] px-2 py-1 hover:bg-slate-50"
                      >
                        Edit / Assign
                      </button>
                      <button
                        type="button"
                        onClick={() => void setMaintenance(v)}
                        className="rounded border border-[#EAE7E1] px-2 py-1 hover:bg-slate-50"
                      >
                        {v.availability === 'MAINTENANCE' ? 'Mark Available' : 'Send Maintenance'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={vehiclesPage}
            limit={vehiclesLimit}
            total={totalVehicles}
            onPageChange={setVehiclesPage}
            onLimitChange={setVehiclesLimit}
            itemLabel="vehicles"
          />
        </Card>

        <Card title="Recent Trip Summaries & Dispatch">
          <form noValidate onSubmit={dispatchTrip} className="mb-4 space-y-2 border-b border-slate-100 pb-3 text-xs">
            <select
              value={tripVehicleId}
              onChange={(e) => setTripVehicleId(e.target.value)}
              className={fieldInputClass(false)}
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber} ({v.vehicleType})
                </option>
              ))}
            </select>
            <select
              value={tripRouteId}
              onChange={(e) => setTripRouteId(e.target.value)}
              className={fieldInputClass(false)}
            >
              <option value="">Ad-hoc Route (Optional)</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                required
                placeholder="Driver Name"
                value={tripDriverName}
                onChange={(e) => setTripDriverName(e.target.value)}
                className={fieldInputClass(false, 'flex-1')}
              />
              <button
                type="submit"
                className="rounded-lg bg-[#111827] px-3 py-1.5 font-semibold text-white"
              >
                Dispatch
              </button>
            </div>
          </form>
          {!dashboard?.recentTrips.length ? (
            <p className="text-xs text-slate-500">No trips recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {dashboard.recentTrips.map((t) => (
                <li key={t.id} className="rounded-lg border border-[#EAE7E1] p-2.5">
                  <p className="font-semibold text-[#111827]">
                    {t.vehicle.registrationNumber} · {t.driverName}
                  </p>
                  <p className="text-slate-500">
                    {t.route?.name ?? 'Ad-hoc trip'} · {t.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {editingVehicle && (
        <Card title={`Edit Vehicle — ${editingVehicle.registrationNumber}`}>
          <form noValidate onSubmit={saveEditVehicle} className="grid gap-3 text-xs sm:grid-cols-4">
            <input
              value={editDriverName}
              onChange={(e) => setEditDriverName(e.target.value)}
              placeholder="Assigned Driver Name"
              className={fieldInputClass(false)}
            />
            <select
              value={editRouteId}
              onChange={(e) => setEditRouteId(e.target.value)}
              className={fieldInputClass(false)}
            >
              <option value="">Keep / No Route</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={editCapacityLbs}
              onChange={(e) => setEditCapacityLbs(e.target.value)}
              placeholder="Capacity (lbs)"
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
                onClick={() => setEditingVehicle(null)}
                className="rounded-lg border border-[#E6E3DC] px-3 py-2 font-medium"
              >
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
