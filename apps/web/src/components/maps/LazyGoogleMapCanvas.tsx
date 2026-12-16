import { Suspense, type ComponentProps } from 'react';
import { lazyNamed } from '@/lib/lazyLoad';
import type {
  GoogleMapCanvas as GoogleMapCanvasImpl,
  GoogleMapMarker,
  GoogleMapPolyline,
} from './GoogleMapCanvas';

export type { GoogleMapMarker, GoogleMapPolyline };

const LazyMapCanvas = lazyNamed(() => import('./GoogleMapCanvas'), 'GoogleMapCanvas');

type GoogleMapCanvasProps = ComponentProps<typeof GoogleMapCanvasImpl>;

export function GoogleMapCanvas(props: GoogleMapCanvasProps) {
  const heightClass = props.heightClassName ?? 'h-72';
  return (
    <Suspense
      fallback={
        <div
          className={`flex ${heightClass} w-full items-center justify-center rounded-2xl border border-[#EAE7E1] bg-[#F8F7F4] text-xs font-medium text-[#6B7280]`}
        >
          Loading interactive map...
        </div>
      }
    >
      <LazyMapCanvas {...props} />
    </Suspense>
  );
}

