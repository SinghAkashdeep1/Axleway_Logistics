import { useSyncExternalStore } from 'react';

export interface ApiLoaderState {
  activeCount: number;
  isSlow: boolean;
  isVerySlow: boolean;
}

const SLOW_THRESHOLD_MS = 450;
const VERY_SLOW_THRESHOLD_MS = 4000;

let activeCount = 0;
let isSlow = false;
let isVerySlow = false;
let slowTimer: ReturnType<typeof setTimeout> | null = null;
let verySlowTimer: ReturnType<typeof setTimeout> | null = null;

let snapshot: ApiLoaderState = { activeCount: 0, isSlow: false, isVerySlow: false };
const listeners = new Set<() => void>();

function emit() {
  snapshot = { activeCount, isSlow, isVerySlow };
  for (const listener of listeners) {
    listener();
  }
}

function clearTimers() {
  if (slowTimer !== null) {
    clearTimeout(slowTimer);
    slowTimer = null;
  }
  if (verySlowTimer !== null) {
    clearTimeout(verySlowTimer);
    verySlowTimer = null;
  }
}

export function beginApiRequest(): () => void {
  activeCount += 1;
  let finished = false;

  if (activeCount === 1) {
    if (slowTimer === null && !isSlow) {
      slowTimer = setTimeout(() => {
        slowTimer = null;
        if (activeCount > 0 && !isSlow) {
          isSlow = true;
          emit();
        }
      }, SLOW_THRESHOLD_MS);
    }

    if (verySlowTimer === null && !isVerySlow) {
      verySlowTimer = setTimeout(() => {
        verySlowTimer = null;
        if (activeCount > 0 && !isVerySlow) {
          isVerySlow = true;
          emit();
        }
      }, VERY_SLOW_THRESHOLD_MS);
    }
  }

  emit();

  return () => {
    if (finished) return;
    finished = true;
    activeCount = Math.max(0, activeCount - 1);
    if (activeCount === 0) {
      clearTimers();
      isSlow = false;
      isVerySlow = false;
    }
    emit();
  };
}

export function resetApiLoaderForTest(): void {
  activeCount = 0;
  isSlow = false;
  isVerySlow = false;
  clearTimers();
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ApiLoaderState {
  return snapshot;
}

export function useApiLoaderState(): ApiLoaderState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

