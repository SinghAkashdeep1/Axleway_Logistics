import { useMemo } from 'react';
import { GoogleMapCanvas, type GoogleMapMarker, type GoogleMapPolyline } from './LazyGoogleMapCanvas';
import { resolveLocationCoords } from './googleMapsLoader';

export interface MapHubPoint {
  id: string;
  code: string;
  name: string;
  city: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  isActive: boolean;
}

export interface MapRouteLine {
  id: string;
  code: string;
  name: string;
  originHubId: string;
  destinationHubId: string;
  transportMode: string;
  isActive: boolean;
}

export interface MapZoneSummary {
  id: string;
  code: string;
  name: string;
  hubId?: string | null;
  postalCodes: string[];
  isActive: boolean;
}

export interface MapProviderProps {
  hubs: MapHubPoint[];
  routes: MapRouteLine[];
  zones: MapZoneSummary[];
}

/**
 * Replaceable Map Provider Adapter powered by Google Maps (`GoogleMapCanvas`).
 * Renders hub markers, zone coverage halos, and hub-to-hub route polylines.
 */
export function LogisticsMapView({
  hubs,
  routes,
  zones,
  provider: CustomProvider,
}: MapProviderProps & { provider?: React.ComponentType<MapProviderProps> }) {
  const { markers, polylines } = useMemo(() => {
    const coordMap = new Map<string, { lat: number; lng: number }>();
    const nextMarkers: GoogleMapMarker[] = hubs.map((h, idx) => {
      const coords = resolveLocationCoords(
        { latitude: h.latitude, longitude: h.longitude, city: h.city },
        idx,
      );
      coordMap.set(h.id, coords);
      const zoneCount = zones.filter((z) => z.hubId === h.id && z.isActive).length;
      return {
        id: h.id,
        lat: coords.lat,
        lng: coords.lng,
        title: `${h.code} (${h.city})`,
        subtitle: `${h.name} · ${zoneCount} active zone(s)`,
        badge: h.isActive ? 'ACTIVE' : 'INACTIVE',
        color: h.isActive ? '#E8501C' : '#9CA3AF',
        radiusMeters: zoneCount > 0 ? 15000 : undefined,
      };
    });

    const nextPolylines: GoogleMapPolyline[] = routes.flatMap((r) => {
      const from = coordMap.get(r.originHubId);
      const to = coordMap.get(r.destinationHubId);
      if (!from || !to) return [];
      return [
        {
          id: r.id,
          path: [from, to],
          color: r.isActive ? '#E8501C' : '#9CA3AF',
          dashed: !r.isActive,
          label: `${r.code} (${r.transportMode})`,
        },
      ];
    });

    return { markers: nextMarkers, polylines: nextPolylines };
  }, [hubs, routes, zones]);

  if (CustomProvider) {
    return <CustomProvider hubs={hubs} routes={routes} zones={zones} />;
  }

  return (
    <GoogleMapCanvas
      title="Configured Network Topology"
      subtitle={`${hubs.length} hubs · ${zones.length} zones · ${routes.length} configured routes`}
      markers={markers}
      polylines={polylines}
      heightClassName="h-72"
      emptyMessage="Add hubs or routes to visualize your logistics network on Google Maps."
    />
  );
}
