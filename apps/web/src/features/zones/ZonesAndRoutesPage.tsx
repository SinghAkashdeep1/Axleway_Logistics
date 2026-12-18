import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { StatusBadge } from '@logistics/ui';
import { CheckCircle2, Search, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useBannerToasts } from '@/components/feedback/ToastContext';
import {
  LogisticsMapView,
  type MapHubPoint,
  type MapRouteLine,
  type MapZoneSummary,
} from '@/components/maps/MapAdapter';
import { Card } from '@/components/ui/Card';
import { Pagination } from '@/components/ui/Pagination';
import { useBackendPagination } from '@/hooks/usePagination';
import { useAuth } from '@/features/auth/AuthContext';
import { apiRequest, ApiClientError } from '@/lib/apiClient';

interface ZoneRow extends MapZoneSummary {
  supportedServices: string[];
  hub?: { code: string; name: string } | null;
}

interface RouteRow extends MapRouteLine {
  transitHours: number;
  originHub: { code: string; name: string };
  destinationHub: { code: string; name: string };
}

export function ZonesAndRoutesPage() {
  const { hasPermission } = useAuth();
  const [hubs, setHubs] = useState<MapHubPoint[]>([]);

  const [postalQuery, setPostalQuery] = useState('1704');
  const [serviceQuery, setServiceQuery] = useState('EXPRESS');
  const [serviceabilityResult, setServiceabilityResult] = useState<{
    serviceable: boolean;
    postalCode: string;
    zones: Array<{ code: string; name: string }>;
  } | null>(null);

  const [zoneCode, setZoneCode] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [zoneHubId, setZoneHubId] = useState('');
  const [zonePostals, setZonePostals] = useState('1200, 1226');

  const [routeCode, setRouteCode] = useState('');
  const [routeName, setRouteName] = useState('');
  const [originHubId, setOriginHubId] = useState('');
  const [destinationHubId, setDestinationHubId] = useState('');
  const [transitHours, setTransitHours] = useState('24');
  const [error, setError] = useState<string | null>(null);
  useBannerToasts(error, setError);

  const {
    items: zones,
    total: totalZones,
    page: zonesPage,
    limit: zonesLimit,
    setPage: setZonesPage,
    setLimit: setZonesLimit,
    reload: reloadZones,
  } = useBackendPagination<ZoneRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: ZoneRow[]; total: number }>(
      `/zones?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  const {
    items: routes,
    total: totalRoutes,
    page: routesPage,
    limit: routesLimit,
    setPage: setRoutesPage,
    setLimit: setRoutesLimit,
    reload: reloadRoutes,
  } = useBackendPagination<RouteRow>(async (nextPage, nextLimit) => {
    const res = await apiRequest<{ items: RouteRow[]; total: number }>(
      `/zones/routes?page=${nextPage}&limit=${nextLimit}`,
    );
    return { items: res.data.items, total: res.data.total };
  });

  useEffect(() => {
    if (!hasPermission('hubs:view')) return;
    apiRequest<MapHubPoint[]>('/hubs')
      .then((hRes) => {
        const list = hRes.data ?? [];
        setHubs(list);
        if (list[0]) {
          setZoneHubId((prev) => prev || list[0].id);
          setOriginHubId((prev) => prev || list[0].id);
          setDestinationHubId((prev) => prev || (list[1] ?? list[0]).id);
        }
      })
      .catch(() => {});
  }, [hasPermission]);

  const load = useCallback(async () => {
    await Promise.all([reloadZones(), reloadRoutes()]);
  }, [reloadZones, reloadRoutes]);

  const checkServiceability = async (e: FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{
      serviceable: boolean;
      postalCode: string;
      zones: Array<{ code: string; name: string }>;
    }>(
      `/zones/serviceability?postalCode=${encodeURIComponent(postalQuery)}&service=${encodeURIComponent(serviceQuery)}`,
    );
    setServiceabilityResult(res.data);
  };

  const createZone = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/zones', {
        method: 'POST',
        body: JSON.stringify({
          code: zoneCode,
          name: zoneName,
          hubId: zoneHubId || undefined,
          postalCodes: zonePostals
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          supportedServices: ['STANDARD', 'EXPRESS'],
        }),
      });
      setZoneCode('');
      setZoneName('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Zone creation failed');
    }
  };

  const toggleZoneActive = async (z: ZoneRow) => {
    try {
      await apiRequest(`/zones/${z.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !z.isActive }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update zone');
    }
  };

  const toggleRouteActive = async (r: RouteRow) => {
    try {
      await apiRequest(`/zones/routes/${r.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !r.isActive }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update route');
    }
  };

  const createRoute = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!originHubId || !destinationHubId) {
      setError('Please select both origin and destination hubs.');
      return;
    }
    if (originHubId === destinationHubId) {
      setError('Origin hub and destination hub must be different.');
      return;
    }
    try {
      await apiRequest('/zones/routes', {
        method: 'POST',
        body: JSON.stringify({
          code: routeCode,
          name: routeName,
          originHubId,
          destinationHubId,
          transitHours: Number(transitHours),
          transportMode: 'LINEHAUL_TRUCK',
        }),
      });
      setRouteCode('');
      setRouteName('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Route creation failed');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Zones, Serviceability & Routes"
        subtitle="Configure postal code coverage, serviceability rules, hub-to-hub lanes, and network topology."
        breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Zones & Routes' }]}
      />

      <LogisticsMapView hubs={hubs} routes={routes} zones={zones} />

      <Card
        title="Serviceability Lookup"
        subtitle="Verify configured service availability by US ZIP code"
      >
        <form noValidate onSubmit={checkServiceability} className="flex flex-wrap gap-3">
          <input
            required
            value={postalQuery}
            onChange={(e) => setPostalQuery(e.target.value)}
            placeholder="Postal Code (e.g. 1704)"
            className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
          />
          <select
            value={serviceQuery}
            onChange={(e) => setServiceQuery(e.target.value)}
            className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
          >
            <option value="STANDARD">STANDARD</option>
            <option value="EXPRESS">EXPRESS</option>
            <option value="SAME_DAY">SAME_DAY</option>
            <option value="FREIGHT">FREIGHT</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-4 py-2 text-xs font-semibold text-white"
          >
            <Search className="h-3.5 w-3.5" /> Check Coverage
          </button>
        </form>

        {serviceabilityResult && (
          <div className="mt-3 flex items-center gap-2 text-xs">
            {serviceabilityResult.serviceable ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="font-semibold text-emerald-800">
                  Serviceable ({serviceabilityResult.postalCode}) — Covered by:{' '}
                  {serviceabilityResult.zones.map((z) => z.name).join(', ')}
                </span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4 text-rose-600" />
                <span className="font-semibold text-rose-800">
                  Not serviceable for {serviceabilityResult.postalCode} under {serviceQuery}.
                </span>
              </>
            )}
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Delivery Zones">
          <form noValidate onSubmit={createZone} className="mb-4 grid gap-2.5 sm:grid-cols-2">
            <input
              required
              placeholder="Code (ZONE-MKT-01)"
              value={zoneCode}
              onChange={(e) => setZoneCode(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            />
            <input
              required
              placeholder="Zone Name"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            />
            <select
              value={zoneHubId}
              onChange={(e) => setZoneHubId(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Postal codes (comma-separated)"
              value={zonePostals}
              onChange={(e) => setZonePostals(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="portal-pill-brand sm:col-span-2 py-2.5 text-xs font-semibold"
            >
              Add Delivery Zone
            </button>
          </form>

          <div className="space-y-2 text-xs">
            {zones.map((z) => (
              <div
                key={z.id}
                className="flex items-center justify-between rounded-xl border border-[#EAE7E1] bg-[#FAF9F7]/60 p-3"
              >
                <div>
                  <p className="font-semibold text-[#111827]">
                    {z.name} ({z.code})
                  </p>
                  <p className="text-slate-500">
                    Postals: {z.postalCodes.join(', ')} · Services: {z.supportedServices.join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={z.isActive ? 'ACTIVE' : 'INACTIVE'}
                    tone={z.isActive ? 'success' : 'neutral'}
                  />
                  <button
                    type="button"
                    onClick={() => void toggleZoneActive(z)}
                    className="rounded border border-[#EAE7E1] bg-white px-2 py-0.5 text-[11px] font-medium hover:bg-slate-50"
                  >
                    {z.isActive ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={zonesPage}
            limit={zonesLimit}
            total={totalZones}
            onPageChange={setZonesPage}
            onLimitChange={setZonesLimit}
            itemLabel="zones"
          />
        </Card>

        <Card title="Configured Hub-to-Hub Routes">
          <form noValidate onSubmit={createRoute} className="mb-4 grid gap-2.5 sm:grid-cols-2">
            <input
              required
              placeholder="Code (RTE-MNL-DVO)"
              value={routeCode}
              onChange={(e) => setRouteCode(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            />
            <input
              required
              placeholder="Route Name"
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            />
            <select
              value={originHubId}
              onChange={(e) => setOriginHubId(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  From: {h.code}
                </option>
              ))}
            </select>
            <select
              value={destinationHubId}
              onChange={(e) => setDestinationHubId(e.target.value)}
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  To: {h.code}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={transitHours}
              onChange={(e) => setTransitHours(e.target.value)}
              placeholder="Transit Hours"
              className="rounded-xl border border-[#EAE7E1] bg-[#FAF9F7] px-3 py-2 text-xs text-[#111827] focus:border-[#E8501C] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              className="portal-pill-brand py-2 text-xs font-semibold"
            >
              Add Route
            </button>
          </form>

          <div className="space-y-2 text-xs">
            {routes.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-[#EAE7E1] bg-[#FAF9F7]/60 p-3"
              >
                <div>
                  <p className="font-semibold text-[#111827]">
                    {r.name} ({r.code})
                  </p>
                  <p className="text-slate-500">
                    {r.originHub.code} → {r.destinationHub.code} · {r.transportMode} (
                    {r.transitHours}h)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={r.isActive ? 'ACTIVE' : 'INACTIVE'}
                    tone={r.isActive ? 'success' : 'neutral'}
                  />
                  <button
                    type="button"
                    onClick={() => void toggleRouteActive(r)}
                    className="rounded border border-[#EAE7E1] bg-white px-2 py-0.5 text-[11px] font-medium hover:bg-slate-50"
                  >
                    {r.isActive ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={routesPage}
            limit={routesLimit}
            total={totalRoutes}
            onPageChange={setRoutesPage}
            onLimitChange={setRoutesLimit}
            itemLabel="routes"
          />
        </Card>
      </div>
    </div>
  );
}
