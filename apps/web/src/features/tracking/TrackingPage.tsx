import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PublicTrackingResult } from '@logistics/shared-types';
import { StatusBadge } from '@logistics/ui';
import { AlertCircle, Calendar, MapPin, PackageSearch, Search } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { GoogleMapCanvas, type GoogleMapMarker, type GoogleMapPolyline } from '@/components/maps/LazyGoogleMapCanvas';
import { resolveLocationCoords } from '@/components/maps/googleMapsLoader';
import { Card } from '@/components/ui/Card';
import { SeoHead } from '@/components/seo/SeoHead';
import { ApiClientError } from '@/lib/apiClient';
import { lookupPublicTracking } from '@/services/publicApiService';

export function TrackingPage({ embedded = false }: { embedded?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialWaybill = searchParams.get('waybill') ?? '';

  const [trackingNumber, setTrackingNumber] = useState(initialWaybill);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PublicTrackingResult | null>(null);
  const [notFoundMessage, setNotFoundMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const performLookup = useCallback(async (waybill: string) => {
    const normalized = waybill.trim().toUpperCase();
    if (!normalized) return;

    setLoading(true);
    setResult(null);
    setNotFoundMessage(null);
    setErrorMessage(null);

    try {
      const data = await lookupPublicTracking(normalized);
      setResult(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setNotFoundMessage(err.message);
      } else if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Tracking service is currently unreachable.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialWaybill.trim()) {
      void performLookup(initialWaybill);
    }
  }, [initialWaybill, performLookup]);

  const { trackingMarkers, trackingPolylines } = useMemo(() => {
    if (!result) return { trackingMarkers: [] as GoogleMapMarker[], trackingPolylines: [] as GoogleMapPolyline[] };
    const originCoords = resolveLocationCoords({ city: result.origin }, 0);
    const destCoords = resolveLocationCoords({ city: result.destination }, 1);
    const markers: GoogleMapMarker[] = [
      {
        id: 'origin',
        lat: originCoords.lat,
        lng: originCoords.lng,
        title: `Origin: ${result.origin}`,
        subtitle: `Waybill ${result.trackingNumber}`,
        badge: 'ORIGIN',
        color: '#E8501C',
      },
      {
        id: 'destination',
        lat: destCoords.lat,
        lng: destCoords.lng,
        title: `Destination: ${result.destination}`,
        subtitle: `Status: ${result.status}`,
        badge: 'DESTINATION',
        color: '#10B981',
      },
    ];
    const polylines: GoogleMapPolyline[] = [
      {
        id: 'route',
        path: [originCoords, destCoords],
        color: '#E8501C',
        dashed: result.status === 'CANCELLED',
      },
    ];
    return { trackingMarkers: markers, trackingPolylines: polylines };
  }, [result]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = trackingNumber.trim().toUpperCase();
    if (!normalized) return;
    setSearchParams({ waybill: normalized });
    void performLookup(normalized);
  };

  return (
    <>
      {!embedded && (
        <SeoHead
          title="Track Shipment"
          description="Look up verified shipment milestones, origin, destination, and chronological timeline by Axleway waybill number."
          canonicalPath="/track"
        />
      )}

      {embedded ? (
        <div className="space-y-6">
          <PageHeader
            title="Live Shipment Tracking"
            subtitle="Look up verified transit milestones, hub scans, and delivery status by waybill number."
            breadcrumbs={[{ label: 'Operations', to: '/dashboard' }, { label: 'Live Tracking' }]}
          />
          <Card>
            <form noValidate onSubmit={handleSubmit} className="flex max-w-2xl flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Enter waybill number (e.g. MEX-PH-2026-1002)"
                aria-label="Tracking number"
                className="flex-1 rounded-lg border border-[#EAE7E1] bg-white px-4 py-2.5 font-mono text-sm text-[#111827] placeholder:font-sans placeholder:text-slate-400 focus:border-[#E8501C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1F2937] disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
                {loading ? 'Searching...' : 'Track Waybill'}
              </button>
            </form>
          </Card>
        </div>
      ) : (
        <section className="marketing-hero border-b border-white/10 py-14 text-white">
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FADAC6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E8501C]" />
              Customer Visibility
            </div>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Public Shipment Tracking
            </h1>
            <p className="mt-3 text-sm text-slate-300 sm:text-base">
              Enter your waybill or tracking reference to view verified transit milestones.
            </p>

            <form noValidate onSubmit={handleSubmit} className="mx-auto mt-7 flex max-w-xl gap-3">
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Enter waybill number (e.g. MEX-PH-2026-1002)"
                aria-label="Tracking number"
                className="flex-1 rounded-lg border border-white/20 bg-white px-4 py-3 font-mono text-sm text-[#111827] placeholder:font-sans placeholder:text-slate-400 focus:border-[#E8501C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#F05A24] to-[#E24B18] shadow-[0_4px_12px_rgba(232,80,28,0.22)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#D44414] disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
                {loading ? 'Searching...' : 'Track'}
              </button>
            </form>
          </div>
        </section>
      )}

      <section className={embedded ? 'mt-6' : 'py-14'}>
        <div className={embedded ? 'max-w-4xl' : 'mx-auto max-w-3xl px-4 sm:px-6'}>
          {!result && !notFoundMessage && !errorMessage && !loading && (
            <div className="rounded-2xl border border-[#EAE7E1] bg-slate-50/70 p-8 text-center">
              <PackageSearch className="mx-auto h-10 w-10 text-slate-400" />
              <h2 className="mt-3 text-base font-semibold text-[#111827]">
                Ready for Waybill Lookup
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                This portal queries the live tracking API and only displays verified shipment
                records.
              </p>
            </div>
          )}

          {notFoundMessage && (
            <div
              role="status"
              className="rounded-2xl border border-amber-200 bg-amber-50/80 p-6 text-sm text-amber-950"
            >
              <p className="font-semibold">Shipment Not Found</p>
              <p className="mt-1 text-amber-900">{notFoundMessage}</p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">Tracking Lookup Error</p>
                <p className="mt-1">{errorMessage}</p>
              </div>
            </div>
          )}

          {result && (
            <div className="liquid-card space-y-6 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                  <p className="text-xs font-medium uppercase text-slate-500">Shipment Reference</p>
                  <h2 className="mt-1 font-mono text-xl font-bold text-[#111827]">
                    {result.trackingNumber}
                  </h2>
                </div>
                <StatusBadge label={result.status} tone="info" />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-[#F25C19]" />
                    <span>Origin</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#111827]">{result.origin}</p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Destination</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#111827]">{result.destination}</p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-[#F25C19]" />
                    <span>Estimated Delivery</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#111827]">
                    {result.estimatedDelivery ?? 'Pending dispatch schedule'}
                  </p>
                </div>
              </div>

              <GoogleMapCanvas
                title="Shipment Route Map"
                subtitle={`${result.origin} → ${result.destination}`}
                markers={trackingMarkers}
                polylines={trackingPolylines}
                heightClassName="h-60"
                showSearch={false}
              />

              <div>
                <h3 className="text-sm font-bold text-[#111827]">Chronological Shipment Timeline</h3>
                {result.timeline.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">No milestone events recorded yet.</p>
                ) : (
                  <ol className="mt-4 space-y-4 border-l-2 border-[#EAE7E1] pl-5">
                    {result.timeline.map((event) => (
                      <li key={event.id} className="relative">
                        <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#F25C19]" />
                        <p className="text-xs font-semibold text-[#111827]">
                          {event.status} · {event.location}
                        </p>
                        <p className="mt-0.5 text-sm text-slate-600">{event.description}</p>
                        <p className="mt-0.5 font-mono text-xs text-slate-400">
                          {event.occurredAt}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
