/**
 * Optional Rise backend client (account, Google Calendar server sync, route
 * estimates). The app is fully functional without it; when EXPO_PUBLIC_API_URL
 * is unset every call reports `not_configured` instead of pretending to work.
 */
import * as SecureStore from 'expo-secure-store';
import type { CommuteMode, TravelPort } from '@rise/engine';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') ?? '';
const TOKEN_KEY = 'rise.apiToken';

export const apiConfigured = BASE_URL.length > 0;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | 'not_configured' | 'network',
  ) {
    super(message);
  }
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  if (!apiConfigured) throw new ApiError('No Rise server is configured for this build.', 'not_configured');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (init.auth !== false) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  } catch {
    throw new ApiError('Can’t reach the Rise server. Check your connection.', 'network');
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === 'string') detail = body.detail;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(detail || `Request failed (${res.status})`, res.status);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export interface Account {
  id: string;
  email: string;
  timezone: string;
}

async function storeSession(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
}

export async function register(email: string, password: string, timezone: string): Promise<Account> {
  const r = await request<{ access_token: string; user: Account }>('/auth/register', { method: 'POST', auth: false, body: JSON.stringify({ email, password, timezone }) });
  await storeSession(r.access_token);
  return r.user;
}

export async function login(email: string, password: string): Promise<Account> {
  const r = await request<{ access_token: string; user: Account }>('/auth/login', { method: 'POST', auth: false, body: JSON.stringify({ email, password }) });
  await storeSession(r.access_token);
  return r.user;
}

export async function me(): Promise<Account | null> {
  if (!apiConfigured || !(await getToken())) return null;
  try {
    return await request<Account>('/me');
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await signOut();
      return null;
    }
    throw e;
  }
}

export async function signOut(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function deleteAccount(): Promise<void> {
  await request<void>('/me', { method: 'DELETE' });
  await signOut();
}

export async function exportAccount(): Promise<unknown> {
  return request<unknown>('/me/export');
}

/** Route estimates via the backend (which holds the maps API key). */
export function createBackendTravelPort(origin: string): TravelPort | null {
  if (!apiConfigured || !origin.trim()) return null;
  return {
    async estimate({ location, mode, arriveBy }: { location: string; mode: CommuteMode; arriveBy: Date }) {
      if (!(await getToken())) return null;
      const r = await request<{ minutes: number | null }>('/travel/estimate', {
        method: 'POST',
        body: JSON.stringify({ origin, destination: location, mode, arrive_by: arriveBy.toISOString() }),
      });
      return r.minutes;
    },
  };
}
