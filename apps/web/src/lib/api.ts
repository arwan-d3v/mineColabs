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

export interface UploadProgressEvent {
  loaded: number;
  total: number;
  percent: number;
}

/**
 * Multipart FormData upload powered by XMLHttpRequest so the UI gets real byte-level
 * upload progress (`0% -> 100%`), clean timeout/network error classification, and
 * single-flight 401 token refresh retry.
 */
export async function apiUploadWithProgress<T>(
  path: string,
  formData: FormData,
  opts: {
    headers?: Record<string, string>;
    onProgress?: (progress: UploadProgressEvent) => void;
    timeoutMs?: number;
  } = {},
  retryOnAuth = true,
): Promise<T> {
  const token = getAccessToken();

  const sendAttempt = (): Promise<{ status: number; responseText: string }> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/api${path}`, true);
      xhr.timeout = opts.timeoutMs ?? 60_000;

      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      if (opts.headers) {
        for (const [k, v] of Object.entries(opts.headers)) {
          xhr.setRequestHeader(k, v);
        }
      }

      xhr.upload.onprogress = (ev) => {
        if (!opts.onProgress) return;
        const total = ev.lengthComputable && ev.total > 0 ? ev.total : 0;
        const percent =
          total > 0 ? Math.min(99, Math.max(1, Math.round((ev.loaded / total) * 100))) : 50;
        opts.onProgress({ loaded: ev.loaded, total, percent });
      };

      xhr.onload = () => {
        if (opts.onProgress && xhr.status >= 200 && xhr.status < 300) {
          opts.onProgress({ loaded: 1, total: 1, percent: 100 });
        }
        resolve({ status: xhr.status, responseText: xhr.responseText });
      };

      xhr.onerror = () => {
        reject(
          new ApiError('Koneksi jaringan terputus saat mengunggah file.', {
            status: 0,
            isNetworkError: true,
          }),
        );
      };

      xhr.ontimeout = () => {
        reject(
          new ApiError('Waktu unggah habis (timeout). Periksa koneksi jaringan Anda.', {
            status: 0,
            isNetworkError: true,
          }),
        );
      };

      xhr.send(formData);
    });

  const { status, responseText } = await sendAttempt();

  if (status === 401 && retryOnAuth) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      return apiUploadWithProgress<T>(path, formData, opts, false);
    }
  }

  let parsed: unknown = undefined;
  if (responseText) {
    try {
      parsed = JSON.parse(responseText);
    } catch {
      // non-json response
    }
  }

  if (status < 200 || status >= 300) {
    const errBody =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
    let message = `Upload gagal (HTTP ${status})`;
    if (errBody?.message) {
      message = Array.isArray(errBody.message)
        ? errBody.message.join(', ')
        : String(errBody.message);
    }
    throw new ApiError(message, {
      status,
      code: typeof errBody?.code === 'string' ? errBody.code : undefined,
      data: errBody,
    });
  }

  return parsed as T;
}
