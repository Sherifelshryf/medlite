import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { readAccessToken, readRefreshToken, storeSession } from './session';

const BASE = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000/v1';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Every API call is made from this server, so without forwarding the caller's
 * address the API would see one client and rate-limit all users together.
 *
 * Behind Nginx, x-forwarded-for reaches the API intact. On Vercel the platform
 * replaces it between the two apps, so the address also travels in a header
 * the API only believes when it carries the shared WEB_PROXY_KEY.
 */
async function clientAddress(): Promise<Record<string, string>> {
  try {
    const incoming = await headers();
    const forwarded = incoming.get('x-forwarded-for');
    if (!forwarded) return {};

    const key = process.env.WEB_PROXY_KEY;
    const client = forwarded.split(',')[0].trim();
    return {
      'x-forwarded-for': forwarded,
      ...(key && { 'x-medlite-client-ip': client, 'x-medlite-proxy-key': key }),
    };
  } catch {
    return {};
  }
}

const messageOf = async (response: Response): Promise<string> => {
  try {
    const body = await response.json();
    return Array.isArray(body.message) ? body.message.join(', ') : (body.message ?? response.statusText);
  } catch {
    return response.statusText;
  }
};

/**
 * Server-side API call. On a 401 it transparently rotates the refresh token
 * once and retries, so a user working through a long clinic day is not thrown
 * back to the login screen every fifteen minutes.
 */
export async function api<T>(
  path: string,
  init: RequestInit & { retry?: boolean } = {},
): Promise<T> {
  const token = await readAccessToken();

  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(await clientAddress()),
      ...init.headers,
    },
    cache: 'no-store',
  });

  if (response.status === 401 && init.retry !== false) {
    const refreshed = await tryRefresh();
    if (refreshed) return api<T>(path, { ...init, retry: false });
    redirect('/login');
  }

  if (!response.ok) throw new ApiError(response.status, await messageOf(response));

  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

async function tryRefresh(): Promise<boolean> {
  const refreshToken = await readRefreshToken();
  if (!refreshToken) return false;

  const response = await fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await clientAddress()) },
    body: JSON.stringify({ refreshToken }),
    cache: 'no-store',
  });

  if (!response.ok) return false;
  await storeSession(await response.json());
  return true;
}

export async function login(email: string, password: string): Promise<void> {
  const response = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await clientAddress()) },
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  });

  if (!response.ok) throw new ApiError(response.status, await messageOf(response));
  await storeSession(await response.json());
}

/**
 * Multipart upload. Kept separate from api() because it must not set a JSON
 * content type: the boundary has to come from the runtime's FormData.
 */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const token = await readAccessToken();

  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(await clientAddress()),
    },
    body: form,
    cache: 'no-store',
  });

  if (!response.ok) throw new ApiError(response.status, await messageOf(response));
  return (await response.json()) as T;
}
