import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

export interface LifecycleSocketEvent {
  eventId: string;
  shipmentId: string;
  trackingNumber: string;
  previousStatus: string;
  newStatus: string;
  location: string;
  description: string;
  occurredAt: string;
}

export function useTrackingSocket(onUpdate: (event: LifecycleSocketEvent) => void, enabled = true) {
  const seenIds = useRef<Set<string>>(new Set());
  const callbackRef = useRef(onUpdate);
  callbackRef.current = onUpdate;

  useEffect(() => {
    if (!enabled) return;

    const socket = io('/ws/tracking', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socket.on('shipment.lifecycle.updated', (event: LifecycleSocketEvent) => {
      if (seenIds.current.has(event.eventId)) return;
      seenIds.current.add(event.eventId);
      callbackRef.current(event);
    });

    return () => {
      socket.disconnect();
    };
  }, [enabled]);
}
