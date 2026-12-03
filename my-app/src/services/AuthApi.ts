import { getApiConfig } from '../config/environement';
import { notifyUnauthorized } from './authEvents';
import { fetchWithRetry, fetchWithTimeout } from './http';

const API_PREFIX = '/api/v1/users';

export type AuthUser = {
  id?: number | string;
  username: string;
  role: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
};

export type LoginResponse = {
  access: string;
  refresh: string;
  user: AuthUser;
};

type RequestOptions = Omit<RequestInit, 'body'> & { body?: Record<string, unknown> };

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { baseUrl, timeoutMs } = getApiConfig();
  const url = `${baseUrl}${API_PREFIX}${path}`;
  const { body, headers: optHeaders, ...rest } = options;
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(optHeaders ?? {}),
  };
  const init: RequestInit & { timeoutMs?: number } = {
    ...rest,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  };
  init.timeoutMs = timeoutMs;

  const res = await fetchWithRetry(() => fetchWithTimeout(url, init));
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401) {
      // Notify the auth layer so it can force logout + clear context
      notifyUnauthorized();
    }

    const message =
      (data.detail && (typeof data.detail === 'string' ? data.detail : data.detail[0])) ||
      data.message ||
      res.statusText ||
      'Une erreur est survenue.';

    const error: Error & { status?: number } = new Error(message);
    error.status = res.status;
    throw error;
  }

  return data as T;
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  return request<LoginResponse>('/token/', {
    method: 'POST',
    body: { username, password },
  });
}

export async function refreshToken(refresh: string): Promise<{ access: string }> {
  const { baseUrl, timeoutMs } = getApiConfig();
  const url = `${baseUrl}${API_PREFIX}/token/refresh/`;

  const doFetch = (): Promise<Response> =>
    fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
      timeoutMs,
    });

  const res = await fetchWithRetry(doFetch);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const message =
      (data.detail && (typeof data.detail === 'string' ? data.detail : data.detail[0])) ||
      data.message ||
      res.statusText ||
      'Une erreur est survenue.';

    const error: Error & { status?: number } = new Error(message);
    error.status = res.status;
    throw error;
  }

  return data as { access: string };
}

export async function getMe(accessToken: string): Promise<AuthUser> {
  return request<AuthUser>('/me/', {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export async function logoutServer(accessToken: string): Promise<{ message: string }> {
  return request<{ message: string }>('/logout/', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}
