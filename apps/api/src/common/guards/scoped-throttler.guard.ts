import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Rate limiting has to key on the end user, not the socket address.
 *
 * The web app calls this API server-side, so without this every request from
 * every provider arrives from 127.0.0.1 and shares one bucket — a handful of
 * page loads would lock out the whole system.
 *
 * Authenticated traffic is therefore keyed by session (a digest of the access
 * token), and unauthenticated traffic — which is what brute-force protection
 * actually needs to cover — is keyed by the originating client IP forwarded by
 * the proxy.
 */
@Injectable()
export class ScopedThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const headers = (req.headers ?? {}) as Record<string, string | undefined>;

    const authorization = headers.authorization;
    if (authorization?.startsWith('Bearer ')) {
      // Keyed on the token, not on a parsed user id: the token has not been
      // verified at this point in the pipeline and must not be trusted for
      // anything beyond bucketing.
      return `session:${createHash('sha256').update(authorization.slice(7)).digest('hex').slice(0, 32)}`;
    }

    const forwarded = headers['x-forwarded-for']?.split(',')[0]?.trim();
    return `ip:${vouchedClientIp(headers) || forwarded || (req.ip as string) || 'unknown'}`;
  }
}

/**
 * On Vercel the platform overwrites x-forwarded-for with the address of
 * whoever called this function, which for every sign-in is the web app's
 * server. So the web app names the browser's address itself, alongside a
 * secret only it holds; without the secret the header is ignored, or anyone
 * calling the API directly could pick a fresh bucket per attempt.
 */
function vouchedClientIp(headers: Record<string, string | undefined>): string | undefined {
  const secret = process.env.WEB_PROXY_KEY;
  const presented = headers['x-medlite-proxy-key'];
  if (!secret || !presented) return undefined;

  const expected = Buffer.from(secret);
  const actual = Buffer.from(presented);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return undefined;

  return headers['x-medlite-client-ip']?.trim() || undefined;
}
