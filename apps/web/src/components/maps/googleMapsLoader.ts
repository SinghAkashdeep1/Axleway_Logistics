import { useEffect, useState } from 'react';

export interface LatLng {
  lat: number;
  lng: number;
}

const CITY_COORDS: Record<string, LatLng> = {
  'new york': { lat: 40.7128, lng: -74.006 },
  nyc: { lat: 40.7128, lng: -74.006 },
  manhattan: { lat: 40.7831, lng: -73.9712 },
  brooklyn: { lat: 40.6782, lng: -73.9442 },
  newark: { lat: 40.7357, lng: -74.1724 },
  'jersey city': { lat: 40.7178, lng: -74.0431 },
  'new jersey': { lat: 40.0583, lng: -74.4057 },
  boston: { lat: 42.3601, lng: -71.0589 },
  massachusetts: { lat: 42.4072, lng: -71.3824 },
  philadelphia: { lat: 39.9526, lng: -75.1652 },
  pennsylvania: { lat: 41.2033, lng: -77.1945 },
  chicago: { lat: 41.8781, lng: -87.6298 },
  illinois: { lat: 40.6331, lng: -89.3985 },
  atlanta: { lat: 33.749, lng: -84.388 },
  georgia: { lat: 32.1656, lng: -82.9001 },
  miami: { lat: 25.7617, lng: -80.1918 },
  florida: { lat: 27.6648, lng: -81.5158 },
  dallas: { lat: 32.7767, lng: -96.797 },
  houston: { lat: 29.7604, lng: -95.3698 },
  texas: { lat: 31.9686, lng: -99.9018 },
  denver: { lat: 39.7392, lng: -104.9903 },
  colorado: { lat: 39.5501, lng: -105.7821 },
  phoenix: { lat: 33.4484, lng: -112.074 },
  arizona: { lat: 34.0489, lng: -111.0937 },
  'los angeles': { lat: 34.0522, lng: -118.2437 },
  ontario: { lat: 34.0633, lng: -117.6509 },
  'san francisco': { lat: 37.7749, lng: -122.4194 },
  california: { lat: 36.7783, lng: -119.4179 },
  seattle: { lat: 47.6062, lng: -122.3321 },
  washington: { lat: 47.7511, lng: -120.7401 },
};

/**
 * Resolves coordinates from explicit lat/lng or falls back to a deterministic
 * city/state lookup with a small index-based jitter so overlapping pins remain distinct.
 */
export function resolveLocationCoords(
  options: {
    latitude?: number | string | null;
    longitude?: number | string | null;
    city?: string | null;
    state?: string | null;
    province?: string | null;
  },
  fallbackIndex = 0,
): LatLng {
  const latNum = options.latitude !== null && options.latitude !== undefined ? Number(options.latitude) : NaN;
  const lngNum = options.longitude !== null && options.longitude !== undefined ? Number(options.longitude) : NaN;
  if (Number.isFinite(latNum) && Number.isFinite(lngNum) && (latNum !== 0 || lngNum !== 0)) {
    return { lat: latNum, lng: lngNum };
  }

  const keys = [options.city, options.state, options.province]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toLowerCase());

  for (const key of keys) {
    if (CITY_COORDS[key]) {
      const base = CITY_COORDS[key];
      const offset = (fallbackIndex % 5) * 0.008;
      return { lat: base.lat + offset, lng: base.lng + offset };
    }
    const partial = Object.entries(CITY_COORDS).find(([k]) => key.includes(k) || k.includes(key));
    if (partial) {
      const offset = (fallbackIndex % 5) * 0.008;
      return { lat: partial[1].lat + offset, lng: partial[1].lng + offset };
    }
  }

  return {
    lat: 39.8283 - (fallbackIndex % 6) * 0.45,
    lng: -98.5795 + (fallbackIndex % 4) * 0.35,
  };
}

export function getGoogleMapsApiKey(): string {
  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim();
  if (envKey) return envKey;
  if (typeof window !== 'undefined') {
    return window.localStorage.getItem('axleway_google_maps_api_key')?.trim() ?? '';
  }
  return '';
}

let loadPromise: Promise<boolean> | null = null;

export function loadGoogleMapsScript(apiKey: string): Promise<boolean> {
  if (!apiKey || typeof window === 'undefined') return Promise.resolve(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((window as any).google?.maps) return Promise.resolve(true);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places,geometry`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      resolve(Boolean((window as any).google?.maps));
    };
    script.onerror = () => {
      loadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

export function useGoogleMaps(): { ready: boolean; hasKey: boolean; error: string | null } {
  const apiKey = getGoogleMapsApiKey();
  const hasKey = Boolean(apiKey);
  const [ready, setReady] = useState<boolean>(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return typeof window !== 'undefined' && Boolean((window as any).google?.maps);
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiKey) {
      setReady(false);
      return;
    }
    let cancelled = false;
    void loadGoogleMapsScript(apiKey).then((ok) => {
      if (cancelled) return;
      if (ok) {
        setReady(true);
        setError(null);
      } else {
        setReady(false);
        setError('Unable to load Google Maps SDK. Check API key or network.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  return { ready, hasKey, error };
}

