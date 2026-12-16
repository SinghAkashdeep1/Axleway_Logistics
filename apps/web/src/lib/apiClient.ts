import type { ApiErrorResponse, ApiResponse } from '@logistics/shared-types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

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
): Promise<ApiResponse<T>> {
  const correlationId = crypto.randomUUID();
  const method = (init?.method ?? 'GET').toUpperCase();
  const csrfToken = MUTATING_METHODS.has(method) ? getCsrfToken() : undefined;

  const hasJsonBody = init?.body !== undefined && !(init.body instanceof FormData);

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(hasJsonBody ? { 'Content-Type': 'application/json' } : {}),
      'x-correlation-id': correlationId,
      ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (
    response.status === 401 &&
    allowRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    if (await refreshSession()) {
      return apiRequest<T>(path, init, false);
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

  return payload;
}
