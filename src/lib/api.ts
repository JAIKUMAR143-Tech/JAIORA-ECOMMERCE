// Memory-only Bearer token holder (never stored in localStorage or sessionStorage)
let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;
let tokenProviderFn: (() => Promise<string | null>) | null = null;

export function setMemoryTokens(access: string | null, refresh?: string | null) {
  inMemoryAccessToken = access;
  if (refresh !== undefined) {
    inMemoryRefreshToken = refresh;
  }
}

export function getMemoryRefreshToken(): string | null {
  return inMemoryRefreshToken;
}

export function registerFirebaseTokenProvider(fn: (() => Promise<string | null>) | null) {
  tokenProviderFn = fn;
}

async function resolveAuthToken(): Promise<string | null> {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (tokenProviderFn) {
    return await tokenProviderFn();
  }
  return null;
}

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth) {
    const token = await resolveAuthToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  // Attempt single automatic token refresh on 401 when using JWT refresh token
  if (res.status === 401 && inMemoryRefreshToken && !path.includes('/api/auth/refresh')) {
    const refreshRes = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: inMemoryRefreshToken }),
    });
    if (refreshRes.ok) {
      const refreshed = await refreshRes.json();
      setMemoryTokens(refreshed.accessToken, refreshed.refreshToken);
      headers['Authorization'] = `Bearer ${refreshed.accessToken}`;
      const retry = await fetch(path, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
      const retryData = await retry.json().catch(() => ({}));
      if (!retry.ok) {
        throw new ApiError(retryData.error || 'Request failed', retry.status, retryData);
      }
      return retryData as T;
    } else {
      setMemoryTokens(null, null);
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data.error || `Request failed with status ${res.status}`,
      res.status,
      data
    );
  }
  return data as T;
}
