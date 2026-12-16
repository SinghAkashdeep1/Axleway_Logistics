import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'axleway_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('chunkloaderror') ||
    msg.includes('loading chunk')
  );
}

function shouldAttemptAutoReload(): boolean {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
    return false;
  }
  const raw = sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
  const lastReloadAt = raw ? Number(raw) : 0;
  if (Number.isFinite(lastReloadAt) && Date.now() - lastReloadAt < CHUNK_RELOAD_COOLDOWN_MS) {
    return false;
  }
  sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(Date.now()));
  return true;
}

export function clearChunkReloadGuard(): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
}

async function importWithRetry<T>(loader: () => Promise<T>): Promise<T> {
  try {
    return await loader();
  } catch (firstError) {
    if (!isChunkLoadError(firstError)) {
      throw firstError;
    }

    // Retry once after a brief delay for transient network blips.
    await new Promise((resolve) => setTimeout(resolve, 400));

    try {
      return await loader();
    } catch (secondError) {
      if (isChunkLoadError(secondError) && shouldAttemptAutoReload()) {
        window.location.reload();
        return new Promise<T>(() => {
          // Keep suspense pending while the browser reloads.
        });
      }
      throw secondError;
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() => importWithRetry(loader));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyNamed<T extends Record<string, ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K,
): LazyExoticComponent<T[K]> {
  return lazy(() =>
    importWithRetry(async () => {
      const mod = await loader();
      return { default: mod[exportName] };
    }),
  );
}

