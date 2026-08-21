import 'server-only';
import { cookies } from 'next/headers';

/**
 * Tokens live in httpOnly cookies and every API call is made from the server,
 * so an access token is never exposed to page JavaScript. That removes the
 * usual XSS token-theft route, which matters more than usual for a system
 * holding patient records.
 */
const ACCESS = 'medlite_at';
const REFRESH = 'medlite_rt';

const secure = process.env.NODE_ENV === 'production';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export async function storeSession(tokens: Tokens): Promise<void> {
  const jar = await cookies();
  jar.set(ACCESS, tokens.accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: tokens.expiresIn,
  });
  jar.set(REFRESH, tokens.refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function readAccessToken(): Promise<string | undefined> {
  return (await cookies()).get(ACCESS)?.value;
}

export async function readRefreshToken(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH)?.value;
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACCESS);
  jar.delete(REFRESH);
}
