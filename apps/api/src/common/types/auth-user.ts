/**
 * The authenticated principal, rebuilt from the access token on every request.
 *
 * `providerId` is the tenant boundary for the whole application. It originates
 * from the signed token and is never read from a body, query, or header, so a
 * client cannot ask for another provider's data.
 */
export interface AuthUser {
  userId: string;
  providerId: string;
  email: string;
  permissions: string[];
}

export interface AccessTokenPayload {
  sub: string;
  pid: string;
  email: string;
  perms: string[];
}
