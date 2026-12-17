import type { ApiErrorResponse, ApiResponse } from '@logistics/shared-types';
import { beginApiRequest } from './apiLoaderStore';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
const DEFAULT_TIMEOUT_MS = 35_000;

export interface ApiRequestOptions {
  skipGlobalLoader?: boolean;
  timeoutMs?: number;
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly correlationId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const CSRF_STORAGE_KEY = 'lf_csrf_token_fallback';

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : undefined;
}

function getCsrfToken(): string | undefined {
  const fromCookie = readCookie('lf_csrf_token');
  if (fromCookie) return fromCookie;
  if (typeof sessionStorage === 'undefined') return undefined;
  return sessionStorage.getItem(CSRF_STORAGE_KEY) ?? undefined;
}

function setCsrfToken(token: string | undefined): void {
  if (typeof sessionStorage === 'undefined') return;
  if (token) {
    sessionStorage.setItem(CSRF_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(CSRF_STORAGE_KEY);
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-correlation-id': crypto.randomUUID() },
    })
      .then(async (response) => {
        if (!response.ok) return false;
        try {
          const json = (await response.json()) as { data?: { csrfToken?: string } };
          if (json?.data?.csrfToken) setCsrfToken(json.data.csrfToken);
        } catch {
          // ignore
        }
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }

  return refreshInFlight;
}

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
  allowRefresh = true,
  options?: ApiRequestOptions,
): Promise<ApiResponse<T>> {
  const correlationId = crypto.randomUUID();
  const method = (init?.method ?? 'GET').toUpperCase();
  const csrfToken = MUTATING_METHODS.has(method) ? getCsrfToken() : undefined;

  const hasJsonBody = init?.body !== undefined && !(init.body instanceof FormData);
  const finishTracking = options?.skipGlobalLoader ? undefined : beginApiRequest();

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;

  const externalSignal = init?.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        cache: init?.cache ?? 'no-store',
        ...init,
        signal: controller.signal,
        credentials: 'include',
        headers: {
          ...(hasJsonBody ? { 'Content-Type': 'application/json' } : {}),
          'x-correlation-id': correlationId,
          ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
          ...(init?.headers ?? {}),
        },
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'REQUEST_TIMEOUT',
          'The server took too long to respond. Please try again.',
          504,
          correlationId,
        );
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'NETWORK_ERROR',
        'Unable to reach the server. Please check your connection and try again.',
        0,
        correlationId,
      );
    }

    if (
      response.status === 401 &&
      allowRefresh &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/refresh')
    ) {
      if (await refreshSession()) {
        return apiRequest<T>(path, init, false, options);
      }
    }

    let payload: ApiResponse<T> | ApiErrorResponse | null = null;
    try {
      payload = (await response.json()) as ApiResponse<T> | ApiErrorResponse;
    } catch {
      throw new ApiClientError(
        'INVALID_RESPONSE',
        `Request failed with status ${response.status}`,
        response.status,
        correlationId,
      );
    }

    if (!response.ok || !payload?.success) {
      const errPayload = payload as ApiErrorResponse | null;
      throw new ApiClientError(
        errPayload?.error?.code ?? 'API_ERROR',
        errPayload?.error?.message ?? `Request failed with status ${response.status}`,
        response.status,
        errPayload?.correlationId ?? correlationId,
        errPayload?.error?.details,
      );
    }

    if (path.startsWith('/auth/logout')) {
      setCsrfToken(undefined);
    } else if (
      payload.data &&
      typeof payload.data === 'object' &&
      'csrfToken' in payload.data &&
      typeof (payload.data as { csrfToken?: unknown }).csrfToken === 'string'
    ) {
      setCsrfToken((payload.data as { csrfToken: string }).csrfToken);
    }

    if (
      typeof window !== 'undefined' &&
      MUTATING_METHODS.has(method) &&
      !path.startsWith('/notifications/in-app')
    ) {
      window.dispatchEvent(new CustomEvent('logistics:activity-mutated'));
    }

    return payload;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    finishTracking?.();
  }
}

export async function downloadApiFile(
  path: string,
  fallbackFilename: string,
  allowRefresh = true,
): Promise<void> {
  const correlationId = crypto.randomUUID();
  const finishTracking = beginApiRequest();

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'x-correlation-id': correlationId,
      },
    });

    if (response.status === 401 && allowRefresh) {
      if (await refreshSession()) {
        return downloadApiFile(path, fallbackFilename, false);
      }
    }

    if (!response.ok) {
      let message = `Download failed with status ${response.status}`;
      try {
        const err = (await response.json()) as ApiErrorResponse;
        if (err?.error?.message) message = err.error.message;
      } catch {
        // ignore JSON parse failure for non-JSON error responses
      }
      throw new ApiClientError('DOWNLOAD_ERROR', message, response.status, correlationId);
    }

    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition') ?? '';
    const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
    const filename = match?.[1] ? decodeURIComponent(match[1].replace(/"/g, '').trim()) : fallbackFilename;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    finishTracking();
  }
}
