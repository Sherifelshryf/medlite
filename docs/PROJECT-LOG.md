# MedLite Provider Medical Management System — Project Log

## Product source and scope

The supplied provider-system brief is the product source of truth. The application is intentionally limited to the defined operational structure: Dashboard, Reservations, Packages / Manage, Patients, Doctors, Reports, Inventory, language control, account actions, and New Appointment.

The following areas are explicitly out of scope unless provider configuration introduces them later: public patient accounts, e-commerce, hospital admissions, laboratory, imaging, and pharmacy POS.

## Completed work

### Phase 0 — interaction and design prototype

- Created a polished desktop-first provider workspace in `index.html`, `src/app.js`, and `src/styles.css`.
- Built source-aligned pages for Dashboard, Reservations, Patients, Packages, Doctors, Reports, and Inventory.
- Added functional in-memory workflows: appointment creation, patient creation, patient/reservation search, navigation, and English/Arabic layout switching.
- Included dashboard KPIs, daily insights, appointment status, doctor availability, alerts, new-appointment fields, and responsive layouts.
- Validated the prototype JavaScript with `node --check`.

### Phase 1 — production application foundation

- Created a pnpm workspace monorepo with `apps/web` and `apps/api`.
- Added a Next.js + TypeScript web app entry point.
- Added a NestJS + TypeScript API entry point, global validation, CORS configuration, versioned API prefix, and `/v1/health` endpoint.
- Added Docker Compose infrastructure for PostgreSQL 16 and Redis 7, both bound to loopback only.
- Added PostgreSQL extension initialization for `pgcrypto` and `citext`.
- Added environment-variable template, ignored secrets/data, and root lifecycle scripts.

## Architecture decisions

| Area | Decision |
| --- | --- |
| Application shape | Modular monolith: Next.js web application plus NestJS REST API |
| Database | PostgreSQL; tenant identifier required on every provider-owned record |
| Cache/background work | Redis, later BullMQ when a source-defined workflow needs it |
| API | `/v1` version prefix; OpenAPI will be enabled alongside authentication |
| Local infrastructure | Docker Compose; PostgreSQL and Redis are not publicly exposed |
| Tenant isolation | Authenticated session determines provider/tenant; clients never select tenant |

## How to run Phase 1 locally

1. Install Node.js 22+, pnpm 9+, and Docker Desktop.
2. Copy `.env.example` to `.env` and replace every example secret.
3. Run `docker compose up -d`.
4. Run `pnpm install`.
5. Run `pnpm dev`.
6. Open `http://localhost:3000`; API health is at `http://localhost:4000/v1/health`.

## Phase 2 — completed 2026-08-18

1. Add Prisma migrations and the tenant/provider, user, role, permission, and audit-log schema.
2. Implement password hashing, login, session refresh/logout, secure reset-token flow, and rate limiting.
3. Add `TenantContext` and authorization guards; prove cross-provider access is denied in automated tests.
4. Migrate the prototype interface into Next.js components and connect it only to authenticated APIs.

## Server placement

The Phase 1 scaffold was copied to `/root/nabta-provider` on the Ubuntu server. The existing `/root/clinic-saas` automation stack was inspected and left unchanged. Project permissions were restricted to owner-write and world-read/execute as appropriate.

**Superseded.** The paragraph below describes the original clickable prototype.
The working application now runs at `https://teamorion.tech/app/` under the
`medlite-api` and `medlite-web` services. The old prototype at
`https://teamorion.tech/nabta/` is a leftover and can be removed.

The interactive prototype was running over HTTPS at `https://teamorion.tech/nabta/`. It is served through a dedicated Nginx location while preserving the existing `teamorion.tech` and N8N sites. The isolated port-3001 preview remains configured locally on the server, but the public route should use HTTPS. This serves the Phase 0 prototype only; PostgreSQL, Redis, the Next.js application, and the NestJS API are deliberately not started because `.env` must contain unique production secrets before they can be safely launched. The server has Node.js 22 and Nginx available; pnpm still needs to be enabled/installed before server-side builds can run. Production deployment should occur only after Phase 2 security controls, migrations, backups, and deployment secrets are reviewed.

## Phase 2 delivery (2026-08-18)

Delivered by the Claude session: git initialisation, PostgreSQL/Redis brought
up, the full Prisma schema and initial migration, seed data for two providers,
authentication, RBAC, tenant isolation, rate limiting, audit logging, the
patients module, and 26 passing e2e tests.

See `docs/STATUS.md` for the current state, `docs/DEVELOPMENT.md` for setup,
and `docs/SECURITY.md` for the security controls that are and are not in place.

The Phase 1 note above stated pnpm still needed installing on the server; it is
present (9.15.4) and the workspace installs and builds.
