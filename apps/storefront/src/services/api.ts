const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let cachedCsrfToken: string | null = null;

async function ensureCsrfToken(): Promise<string> {
  if (cachedCsrfToken) return cachedCsrfToken;
  const res = await fetch(`${API_BASE}/auth/csrf-token`, {
    credentials: 'include',
  });
  const json = await res.json();
  cachedCsrfToken = json?.data?.csrfToken ?? '';
  return cachedCsrfToken ?? '';
}

export function clearCsrfCache() {
  cachedCsrfToken = null;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown[];

  constructor(status: number, code: string, message: string, details?: unknown[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; meta?: { page: number; limit: number; total: number; totalPages: number } }> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = await ensureCsrfToken();
    if (token) headers.set('X-CSRF-Token', token);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const payload = await res.json().catch(() => null);

  if (!res.ok || !payload?.success) {
    if (res.status === 403 && payload?.error?.code === 'CSRF_INVALID') {
      cachedCsrfToken = null;
    }
    throw new ApiError(
      res.status,
      payload?.error?.code || 'REQUEST_FAILED',
      payload?.error?.message || `Request failed with status ${res.status}`,
      payload?.error?.details
    );
  }

  return { data: payload.data as T, meta: payload.meta };
}
