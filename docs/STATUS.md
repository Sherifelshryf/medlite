# Project status

Last updated: 2026-08-18

## Where the project actually stands

Three earlier sessions produced work that did not compose: a vanilla-JS
prototype, a backend scaffold with no frontend, and a React frontend with no
backend whose source was never placed on this server. The Phase 2 work replaced
the missing middle — the data layer and the security model — because every
remaining requirement depends on them.

## Done

| Area | State |
| --- | --- |
| Version control | Initialised. The project previously had none. |
| Database | PostgreSQL 16 + Redis 7 running, loopback-only. 26 tables migrated. |
| Schema | Full source-defined model: providers, modules, branches, clinics, users/roles/permissions, doctors + schedules, patients, appointments, visit types, services, packages, inventory, audit logs. |
| Authentication | Argon2id, JWT access tokens, rotating hashed refresh tokens, password reset, logout / logout-all. |
| Authorization | Global auth-by-default guard, per-route permission guard, 18-permission catalogue, three seeded roles. |
| Tenant isolation | Enforced from the token on every query. Proven by tests. |
| Rate limiting | Login, refresh, and password reset, per IP, env-configurable. |
| Audit logging | Service in place; wired into auth and patients. |
| Seed data | Two independent providers, 8 patients, 5 doctors, 276 appointments spanning 60 days back and 7 forward. |
| Tests | 74 e2e tests passing (auth, tenant isolation, appointments, audit, documents). |
| Patients API | Search, duplicate detection, read, create, update — the reference implementation for the remaining modules. |
| Appointments API | Booking with the source-defined fields, doctor availability, double-booking prevention, status lifecycle with history, reschedule/cancel/reinstate, filtered reservations list, and the dashboard day summary. |

## Not done

Frontend: `apps/web` is still the placeholder landing page. Every screen —
login, dashboard, reservations, packages, patients, doctors, reports,
inventory — remains to be built.

Backend modules still to write, each following the patients/appointments
pattern: doctors + schedules (the schedule data exists and is enforced, but
there is no API to edit it yet), packages + usage, inventory + stock ledger,
reports, provider settings, and user management.

Operations: backups, restore rehearsal, monitoring, and API TLS.

## Constraints worth knowing

**The server is far smaller than the brief assumes.** The target was
4 vCPU / 8 GB RAM; this machine has **961 MB total**, with roughly 490 MB free
alongside the existing n8n and Evolution API stacks. Consequences:

- Jest cannot type-check during tests; types are checked separately.
- Next.js production builds will be tight. Build elsewhere, or add swap.
- 20 providers × 10 concurrent users is not achievable on this box. It is fine
  for development; production needs the specified hardware.

**The live demo is a dead end.** `https://teamorion.tech/nabta/` serves a
compiled bundle from Google AI Studio whose source is not on this server. It is
useful as a visual reference and nothing else — it has no persistence and no
API calls. It has been left running deliberately; nothing depends on it.

## Decisions taken

| Decision | Rationale |
| --- | --- |
| Rebuild the UI in Next.js rather than recover the AI Studio source | The bundle is a client-only SPA with in-memory state; it would need restructuring for auth and tenancy regardless. |
| Prisma 7 with the `pg` driver adapter | Current major. Connection URL lives in `prisma.config.ts`, not the schema. |
| Email unique per provider, not globally | A person may work for two providers, and a global constraint would leak tenant membership at the login screen. |
| 404 rather than 403 for other tenants' records | A 403 confirms the record exists, which is itself a leak. |
| Schedule times stored as minutes from midnight | Keeps overlap and double-booking checks integer arithmetic, with no timezone ambiguity inside a provider. |
| Inventory archived, never deleted | Usage history must keep pointing at a real row. |
| Patient documents stored on local disk, not S3 | One server, no object storage configured yet. The interface is S3-shaped so it can move without changing callers. |
| An insurer requires an expiry date and a scanned card | Cover that cannot be dated or evidenced cannot be checked at the desk. Enforced in the API, not only the form. |
| Free rooms derived from clinics, not a rooms table | The dashboard needs the figure but the source structure defines no rooms entity; a free room is a clinic with nobody currently in it. |
| Reschedule is its own endpoint, not part of update | Moving an appointment must re-run availability checks; a general field update must not. |
| Paginated lists are not wrapped in a transaction | Prisma resolves relation includes in parallel on the transaction's single connection, which pg 9 removes. A list and its count do not need one snapshot. |
| Permissions global, roles per-provider | The vocabulary is universal; only the assignment differs per tenant. |
