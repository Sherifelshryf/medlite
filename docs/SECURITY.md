# Security controls

This documents what is implemented. It is not a claim of legal compliance:
HIPAA, GDPR, and local medical-records law impose deployment-specific
obligations — data residency, retention, breach notification, business
associate agreements — that must be reviewed separately before real patient
data is stored.

## Authentication

- Passwords hashed with Argon2id. Login verifies against a dummy hash when the
  address is unknown, so response timing does not reveal which accounts exist.
- Access tokens are short-lived JWTs (15 minutes by default) carrying the user,
  their provider, and their resolved permissions.
- Refresh tokens are 48 random bytes, stored only as a SHA-256 digest, and
  rotated on every use. Presenting a consumed token fails, so a captured token
  is single-use.
- Only an administrator (`user:manage`) sets passwords, through
  `POST /v1/users/:id/password`, for anyone on their own provider's staff,
  themselves included. There is no self-service change and no emailed reset.
  Setting a password revokes every existing session for that user. The
  `password_reset_tokens` table is left over from the old reset flow and is
  unused.

## Authorization

- `JwtAuthGuard` is registered globally: routes are authenticated by default
  and must opt out explicitly with `@Public()`. A new controller cannot ship
  unprotected by omission.
- `PermissionsGuard` enforces `@RequirePermissions(...)` against the permission
  set carried in the token. The vocabulary lives in
  `src/common/permissions.catalogue.ts`.
- Roles are per-provider; the permission catalogue is global.

## Tenant isolation

`providerId` comes from the signed access token and never from a request body,
query string, or header.

- Every query filters on `providerId` first.
- Reads of another tenant's record return 404, not 403, so IDs cannot be probed
  for existence.
- Writes use `updateMany` with the tenant filter, so a write cannot escape the
  tenant even if an earlier check were bypassed.
- Cross-tenant foreign keys are rejected — e.g. referencing another provider's
  doctor as a referrer returns 404.
- `ValidationPipe` runs with `forbidNonWhitelisted`, so an injected
  `providerId` in a request body is rejected outright rather than ignored.

Verified by `apps/api/test/tenant-isolation.e2e-spec.ts`.

## Rate limiting

Per-IP, configurable via environment:

| Endpoint | Default |
| --- | --- |
| Login | 5 / minute |
| Refresh | 20 / minute |
| Everything else | 120 / minute |

`trust proxy` is enabled so the real client IP is used behind Cloudflare/Nginx.

## Audit logging

`AuditService` records provider, actor, action, entity, IP, and user agent.
Writes are best-effort: an audit failure is logged but never fails the action
it describes. Currently covers login, passwords set by an administrator
(`user.password_set`, never the password itself), and patient create/update;
extend it as each module lands.

## Stored documents

Scanned patient paperwork (insurance cards) is held outside the web root, in
`storage/` with 0700 permissions and 0600 files. Nothing about it is reachable
by URL:

- Filenames are generated; the uploaded name is stored for display only and
  never used as a path.
- Only JPEG, PNG, WebP, HEIC and PDF are accepted, up to 8 MB, checked
  server-side.
- Reads go through an authenticated, permission-checked, tenant-scoped
  endpoint that re-verifies the document belongs to the caller's provider.
  Another tenant gets 404; an anonymous request gets 401.
- Responses carry `no-store`, `nosniff`, and a restrictive CSP.
- Uploads, reads, and deletions are all written to the audit log.

The layout is deliberately S3-shaped (provider prefix plus opaque key) so it
can move to object storage without changing callers.

**`storage/` must be included in backups** — it is not in the database.

## Not yet implemented
- Automated backups, off-site copies, and a rehearsed restore.
- Monitoring and alerting for errors, resources, and backup failures.
- Secrets management beyond a `.env` file with 600 permissions.
- TLS termination for the API (currently only the static prototype is served
  over HTTPS).
