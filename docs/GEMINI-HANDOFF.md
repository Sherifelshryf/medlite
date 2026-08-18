# Gemini handoff — Nabta Provider Medical Management System

## Current server location

`/root/nabta-provider`

The live clickable prototype is available at:

`https://teamorion.tech/nabta/`

It is an Nginx-served static preview. The secure route maps to `/var/www/nabta-provider`; source remains in `/root/nabta-provider`.

## What exists

- `index.html`, `src/app.js`, `src/styles.css`: polished functional frontend prototype with local in-memory data.
- `apps/web`: Next.js 15 + TypeScript application scaffold.
- `apps/api`: NestJS 11 + TypeScript application scaffold with global validation, CORS, and `GET /v1/health`.
- `docker-compose.yml`: local PostgreSQL 16 and Redis 7 infrastructure, bound only to loopback.
- `.env.example`: required environment variable names. **Do not use the sample values in production.**
- `docs/PROJECT-LOG.md`: implementation and deployment history.
- `infra/postgres/init/01-extensions.sql`: PostgreSQL extensions.
- `infra/nginx-nabta-prototype.conf`: unused port-3001 preview configuration.
- `infra/nginx-teamorion.conf`: active HTTPS `/nabta/` location configuration source.

## Production work still required

1. Enable/install pnpm on the server, install workspace packages, and build the applications.
2. Create a real `.env` with strong unique secrets.
3. Add Prisma and migrations for provider/tenant, users, roles, permissions, and audit logs.
4. Implement authentication, session handling, password reset, rate limiting, tenant context, and authorization guards.
5. Add automated tests proving cross-tenant access is denied.
6. Implement data-backed patients, reservations, doctors, packages, inventory, and reports.
7. Replace the static preview with the built Next.js application behind Nginx.
8. Configure backups, monitoring, and a documented restore procedure before sensitive data is stored.

## Existing services to preserve

- `/root/clinic-saas` is an unrelated existing automation stack. Do not modify it.
- Existing Nginx sites for `teamorion.tech` and `n8n.teamorion.tech` must remain functional.
- The `/nabta/` location was added to the TLS virtual host for `teamorion.tech`. A server-side backup exists at `/etc/nginx/sites-available/teamorion.backup-20260818`.

## Safe verification

```bash
cd /root/nabta-provider
nginx -t
curl -I https://teamorion.tech/nabta/
curl -I http://127.0.0.1:3001/
```
