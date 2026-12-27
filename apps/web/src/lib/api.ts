const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';

const ACCESS_TOKEN_KEY = 'mc_access_token';
const REFRESH_TOKEN_KEY = 'mc_refresh_token';

export const AUTH_EXPIRED_EVENT = 'mc:auth-expired';

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;
  isNetworkError: boolean;

  constructor(
    message: string,
    opts: { status: number; code?: string; data?: unknown; isNetworkError?: boolean },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.code = opts.code;
    this.data = opts.data;
    this.isNetworkError = Boolean(opts.isNetworkError);
  }
}

export function isNetworkOrOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof ApiError && err.isNetworkError) return true;
  if (err instanceof TypeError) return true;
  return false;
}

// Single-flight promise lock prevents parallel 401 calls from triggering
// refresh-token reuse detection and force-logging out the user.
let inflightRefresh: Promise<string | null> | null = null;

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(accessToken: string, refreshToken: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearTokens() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

function notifyAuthExpired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
  }
}

async function performRefreshTokens(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      clearTokens();
      notifyAuthExpired();
      return null;
    }

    const data = await res.json();
    if (!data?.accessToken || !data?.refreshToken) {
      clearTokens();
      notifyAuthExpired();
      return null;
    }

    setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

async function tryRefreshTokens(): Promise<string | null> {
  if (!inflightRefresh) {
    inflightRefresh = performRefreshTokens().finally(() => {
      inflightRefresh = null;
    });
  }
  return inflightRefresh;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true,
): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(options.headers);
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      ...options,
      headers,
    });
  } catch (err) {
    throw new ApiError(
      err instanceof Error ? err.message : 'Network error — server unreachable',
      { status: 0, isNetworkError: true },
    );
  }

  if (res.status === 401 && retryOnAuth) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let errBody: Record<string, unknown> | undefined;
    try {
      errBody = (await res.json()) as Record<string, unknown>;
      if (errBody?.message) {
        message = Array.isArray(errBody.message)
          ? errBody.message.join(', ')
          : String(errBody.message);
      }
    } catch {
      // ignore non-json error response
    }
    throw new ApiError(message, {
      status: res.status,
      code: typeof errBody?.code === 'string' ? errBody.code : undefined,
      data: errBody,
    });
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export async function apiFetchBlob(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true,
): Promise<Blob> {
  const token = getAccessToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}/api${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && retryOnAuth) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      return apiFetchBlob(path, options, false);
    }
  }

  if (!res.ok) {
    throw new ApiError(`Export request failed (${res.status})`, {
      status: res.status,
    });
  }

  return res.blob();
}
