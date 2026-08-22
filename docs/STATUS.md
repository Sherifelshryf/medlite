# Project status

Last updated: 2026-08-22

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
| Tests | 99 e2e tests passing (auth, tenant isolation, appointments, vaccination stock, audit, documents, role privileges). |
| Patients API | Search, duplicate detection, read, create, update — the reference implementation for the remaining modules. |
| Naming | The product is MedLite. The server directory, the Docker Compose project, and the database keep the original `nabta` names: renaming the Compose project orphans the volumes and the data disappears with them. |
| Clock | Times are shown on a 12-hour clock throughout; the API stores and compares instants, and formatting is a presentation concern. |
| Opening hours | Every doctor is scheduled midnight to midnight, seven days. The working-hours, break, and day-off rules still exist and are still enforced — they are provider configuration. |
| Roles | Three account types: administrator (everything), secretary (front desk, read-only on stock and reports), doctor (own clinic list, read-only on patients, records consumables). Doctors' logins are bound to their doctor record. |
| Inventory | Items and categories, stock states, restock, counted adjustment, archive/restore, and an append-only movement ledger. Vaccination bookings and clinician consumption both write to it. |
| Appointments API | Booking with the source-defined fields, doctor availability, double-booking prevention, status lifecycle with history, reschedule/cancel/reinstate, filtered reservations list, and the dashboard day summary. |

## Not done

Frontend: `apps/web` is still the placeholder landing page. Every screen —
login, dashboard, reservations, packages, patients, doctors, reports,
inventory — remains to be built.

Backend modules still to write, each following the patients/appointments
pattern: packages + usage, reports, provider settings, and user management.
Doctor schedules are enforced when booking but there is still no screen to
edit them.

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

## Known leftovers

- `https://teamorion.tech/nabta/` still serves the original clickable mockup
  from a superseded session. It is unrelated to the running application and can
  be removed by deleting the `location /nabta/` block from
  `/etc/nginx/sites-available/teamorion` and reloading Nginx.
- The server directory, the Docker Compose project, and the database keep the
  name `nabta`. Renaming the Compose project would create new empty volumes and
  the data would disappear with them; a rename needs a volume migration, not a
  find and replace.
