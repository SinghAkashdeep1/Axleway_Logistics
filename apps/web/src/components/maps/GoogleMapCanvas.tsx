import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { useGoogleMaps, type LatLng } from './googleMapsLoader';

export interface GoogleMapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  badge?: string;
  color?: string;
  radiusMeters?: number;
}

export interface GoogleMapPolyline {
  id: string;
  path: LatLng[];
  color?: string;
  dashed?: boolean;
  label?: string;
}

interface GoogleMapCanvasProps {
  title?: string;
  subtitle?: string;
  markers: GoogleMapMarker[];
  polylines?: GoogleMapPolyline[];
  heightClassName?: string;
  showSearch?: boolean;
  onMarkerClick?: (marker: GoogleMapMarker) => void;
  onMapClick?: (coords: LatLng) => void;
  emptyMessage?: string;
}

const DEFAULT_CENTER: LatLng = { lat: 39.8283, lng: -98.5795 }; // Continental US center

export function GoogleMapCanvas({
  title,
  subtitle,
  markers,
  polylines = [],
  heightClassName = 'h-72',
  showSearch = true,
  onMarkerClick,
  onMapClick,
}: GoogleMapCanvasProps) {
  const { ready: googleReady, hasKey } = useGoogleMaps();
  const useGoogle = googleReady && hasKey;

  const googleContainerRef = useRef<HTMLDivElement | null>(null);
  const googleMapRef = useRef<google.maps.Map | null>(null);
  const googleOverlaysRef = useRef<Array<{ setMap: (m: null) => void }>>([]);
  const googleInfoRef = useRef<google.maps.InfoWindow | null>(null);

  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const leafletTileLayerRef = useRef<L.TileLayer | null>(null);

  const [mapType, setMapType] = useState<'roadmap' | 'satellite' | 'terrain'>('roadmap');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);

  const onMarkerClickRef = useRef(onMarkerClick);
  onMarkerClickRef.current = onMarkerClick;
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const fitBounds = () => {
    if (useGoogle && googleMapRef.current && typeof google !== 'undefined') {
      const map = googleMapRef.current;
      if (markers.length === 0) {
        map.setCenter(DEFAULT_CENTER);
        map.setZoom(6);
      } else if (markers.length === 1) {
        map.setCenter({ lat: markers[0].lat, lng: markers[0].lng });
        map.setZoom(13);
      } else {
        const bounds = new google.maps.LatLngBounds();
        markers.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
        map.fitBounds(bounds, 48);
      }
      return;
    }

    if (leafletMapRef.current) {
      const map = leafletMapRef.current;
      if (markers.length === 0) {
        map.setView([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], 6);
      } else if (markers.length === 1) {
        map.setView([markers[0].lat, markers[0].lng], 13);
      } else {
        const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [36, 36] });
      }
    }
  };

  // Google Maps mode (when VITE_GOOGLE_MAPS_API_KEY is configured)
  useEffect(() => {
    if (!useGoogle || !googleContainerRef.current || typeof google === 'undefined') return;

    if (!googleMapRef.current) {
      googleMapRef.current = new google.maps.Map(googleContainerRef.current, {
        center: markers[0] ? { lat: markers[0].lat, lng: markers[0].lng } : DEFAULT_CENTER,
        zoom: markers.length === 1 ? 12 : 6,
        mapTypeId: mapType,
        streetViewControl: false,
        fullscreenControl: true,
        mapTypeControl: false,
      });
      googleInfoRef.current = new google.maps.InfoWindow();
      googleMapRef.current.addListener('click', (e: google.maps.MapMouseEvent) => {
        if (e.latLng && onMapClickRef.current) {
          onMapClickRef.current({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        }
      });
    }

    const map = googleMapRef.current;
    map.setMapTypeId(mapType);

    googleOverlaysRef.current.forEach((ov) => ov.setMap(null));
    googleOverlaysRef.current = [];

    polylines.forEach((line) => {
      if (line.path.length < 2) return;
      const poly = new google.maps.Polyline({
        path: line.path,
        geodesic: true,
        strokeColor: line.color ?? '#E8501C',
        strokeOpacity: line.dashed ? 0 : 0.88,
        strokeWeight: 3,
        icons: line.dashed
          ? [
              {
                icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.75, scale: 3 },
                offset: '0',
                repeat: '14px',
              },
            ]
          : [
              {
                icon: { path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 2.8 },
                offset: '50%',
              },
            ],
        map,
      });
      googleOverlaysRef.current.push(poly);
    });

    markers.forEach((m) => {
      const color = m.color ?? '#E8501C';
      const marker = new google.maps.Marker({
        position: { lat: m.lat, lng: m.lng },
        map,
        title: m.title,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      });

      marker.addListener('click', () => {
        googleInfoRef.current?.setContent(buildPopupHtml(m));
        googleInfoRef.current?.open(map, marker);
        onMarkerClickRef.current?.(m);
      });
      googleOverlaysRef.current.push(marker);

      if (m.radiusMeters && m.radiusMeters > 0) {
        const circle = new google.maps.Circle({
          strokeColor: color,
          strokeOpacity: 0.35,
          strokeWeight: 1.5,
          fillColor: color,
          fillOpacity: 0.1,
          map,
          center: { lat: m.lat, lng: m.lng },
          radius: m.radiusMeters,
        });
        googleOverlaysRef.current.push(circle);
      }
    });

    fitBounds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useGoogle, markers, polylines, mapType]);

  // Free OpenStreetMap + Leaflet mode (no API key / no billing required)
  useEffect(() => {
    if (useGoogle || !leafletContainerRef.current) return;

    if (!leafletMapRef.current) {
      const map = L.map(leafletContainerRef.current, {
        center: markers[0] ? [markers[0].lat, markers[0].lng] : [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng],
        zoom: markers.length === 1 ? 12 : 6,
      });
      map.on('click', (e: L.LeafletMouseEvent) => {
        onMapClickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      leafletMapRef.current = map;
      leafletLayerGroupRef.current = L.layerGroup().addTo(map);
    }

    const map = leafletMapRef.current;

    if (leafletTileLayerRef.current) {
      leafletTileLayerRef.current.remove();
    }
    const tileUrl =
      mapType === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : mapType === 'terrain'
          ? 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
          : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      mapType === 'satellite'
        ? 'Tiles &copy; Esri'
        : mapType === 'terrain'
          ? '&copy; OpenTopoMap'
          : '&copy; OpenStreetMap contributors';

    leafletTileLayerRef.current = L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).addTo(map);

    const group = leafletLayerGroupRef.current;
    if (group) {
      group.clearLayers();

      polylines.forEach((line) => {
        if (line.path.length < 2) return;
        const poly = L.polyline(
          line.path.map((p) => [p.lat, p.lng] as [number, number]),
          {
            color: line.color ?? '#E8501C',
            weight: 3,
            opacity: line.dashed ? 0.65 : 0.9,
            dashArray: line.dashed ? '6 6' : undefined,
          },
        );
        if (line.label) poly.bindTooltip(line.label);
        poly.addTo(group);
      });

      markers.forEach((m) => {
        const color = m.color ?? '#E8501C';
        if (m.radiusMeters && m.radiusMeters > 0) {
          L.circle([m.lat, m.lng], {
            radius: m.radiusMeters,
            color,
            weight: 1.5,
            opacity: 0.4,
            fillColor: color,
            fillOpacity: 0.1,
          }).addTo(group);
        }

        const marker = L.circleMarker([m.lat, m.lng], {
          radius: 8,
          color: '#FFFFFF',
          weight: 2.5,
          fillColor: color,
          fillOpacity: 1,
        });
        marker.bindPopup(buildPopupHtml(m));
        marker.on('click', () => onMarkerClickRef.current?.(m));
        marker.addTo(group);
      });
    }

    fitBounds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useGoogle, markers, polylines, mapType]);

  // Cleanup Leaflet instance on unmount
  useEffect(() => {
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletLayerGroupRef.current = null;
        leafletTileLayerRef.current = null;
      }
    };
  }, []);

  const handleGeocodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    const q = searchQuery.trim();
    if (!q) return;

    const localMatch = markers.find(
      (m) =>
        m.title.toLowerCase().includes(q.toLowerCase()) ||
        (m.subtitle ?? '').toLowerCase().includes(q.toLowerCase()),
    );
    if (localMatch) {
      if (useGoogle && googleMapRef.current) {
        googleMapRef.current.setCenter({ lat: localMatch.lat, lng: localMatch.lng });
        googleMapRef.current.setZoom(13);
      } else if (leafletMapRef.current) {
        leafletMapRef.current.setView([localMatch.lat, localMatch.lng], 13);
      }
      onMarkerClickRef.current?.(localMatch);
      return;
    }

    if (useGoogle && googleMapRef.current && typeof google !== 'undefined') {
      const geocoder = new google.maps.Geocoder();
      geocoder.geocode({ address: q }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          googleMapRef.current?.setCenter(results[0].geometry.location);
          googleMapRef.current?.setZoom(13);
        } else {
          setSearchError('Location not found.');
        }
      });
      return;
    }

    // Free OpenStreetMap Nominatim search
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
      );
      const data = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (data[0] && leafletMapRef.current) {
        leafletMapRef.current.setView([Number(data[0].lat), Number(data[0].lon)], 13);
      } else {
        setSearchError('Location not found.');
      }
    } catch {
      setSearchError('Unable to search location right now.');
    }
  };

  return (
    <div className="rounded-[18px] border border-[#EAE7E1] bg-white p-5 shadow-[0_1px_3px_rgba(17,24,39,0.03)]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          {title && (
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#111827]">{title}</h2>
          )}
          {subtitle && <p className="text-xs text-[#8A8F98]">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showSearch && (
            <form noValidate onSubmit={(e) => void handleGeocodeSearch(e)} className="flex items-center gap-1">
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search place or marker..."
                  className="w-44 rounded-lg border border-[#EAE7E1] bg-[#FAF9F7] py-1.5 pl-8 pr-2.5 text-xs focus:border-[#E8501C] focus:bg-white focus:outline-none"
                />
              </div>
            </form>
          )}

          <div className="inline-flex rounded-lg border border-[#EAE7E1] bg-[#FAF9F7] p-0.5 text-[11px] font-medium">
            {(['roadmap', 'satellite', 'terrain'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setMapType(mode)}
                className={`rounded-md px-2 py-1 capitalize transition-colors ${
                  mapType === mode
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-slate-500 hover:text-[#111827]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fitBounds}
            title="Fit all markers"
            className="inline-flex items-center gap-1 rounded-lg border border-[#EAE7E1] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#111827] hover:bg-[#FAF9F7]"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#E8501C]" />
            Fit
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE7E1] bg-[#FAF9F7] px-2.5 py-1 text-[11px] font-medium text-[#4B5563]">
            <MapPin className="h-3 w-3 text-[#E8501C]" />
            {markers.length} pins
          </span>
        </div>
      </div>

      {searchError && <p className="mb-2 text-xs text-rose-600">{searchError}</p>}

      {useGoogle ? (
        <div
          ref={googleContainerRef}
          className={`${heightClassName} w-full overflow-hidden rounded-2xl border border-[#EAE7E1]`}
        />
      ) : (
        <div
          ref={leafletContainerRef}
          className={`${heightClassName} z-0 w-full overflow-hidden rounded-2xl border border-[#EAE7E1]`}
        />
      )}
    </div>
  );
}

function buildPopupHtml(m: GoogleMapMarker): string {
  return `
    <div style="font-family:Inter,sans-serif;min-width:160px;padding:2px 4px;">
      <div style="font-weight:700;font-size:13px;color:#111827;">${escapeHtml(m.title)}</div>
      ${m.subtitle ? `<div style="font-size:11px;color:#4B5563;margin-top:2px;">${escapeHtml(m.subtitle)}</div>` : ''}
      ${m.badge ? `<div style="display:inline-block;margin-top:6px;padding:2px 8px;border-radius:999px;background:#FEF3EB;color:#D95B26;font-size:10px;font-weight:600;">${escapeHtml(m.badge)}</div>` : ''}
    </div>
  `;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
