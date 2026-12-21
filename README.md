# MedLite

A multi-tenant clinic management system. Each provider (a clinic or medical
center) gets its own workspace for appointments, patients, doctors, packages,
inventory, and reports. Several providers can share one deployment and none of
them can see another's data.

The interface is in English and Arabic, with full right-to-left support.

## Features

- **Sign-in and sessions.** Argon2id password hashing, short-lived access
  tokens, rotating refresh tokens, password reset, and sign-out from all
  devices. Login and reset requests are rate limited.
- **Roles and permissions.** Three roles per provider (administrator,
  secretary, doctor), built from a single permission list. Every API route
  checks permissions.
- **Tenant isolation.** Every query is scoped to the provider in the caller's
  token. Another provider's record returns 404, so its existence is not
  revealed.
- **Dashboard.** The day's summary, a daily cash sheet (appointments,
  packages, cash and card, discounts, outstanding amounts), and payment
  alerts.
- **Reservations.** Booking with doctor availability checks and double-booking
  prevention, reschedule, cancel, no-show, a status history, and a live queue
  (check-in, waiting, in the room) that refreshes without reloading.
- **Doctor's view.** A "My appointments" page with a medical history card
  (allergies, chronic conditions, blood type, past visits), clinical notes,
  prescriptions, diagnosis, and optional vitals (height, weight, blood
  pressure, with BMI calculated).
- **Patients.** Search, duplicate detection, registration with allergies and
  blood type, insurance details, and document uploads.
- **Doctors.** Doctor records with a live status (in session, available, on
  break, off duty) worked out from their schedule and the appointment book.
- **Packages.** Create packages, sell them to patients, take payment, and
  track sessions used.
- **Inventory.** Items and categories, stock levels, restock, counted
  adjustments, archive and restore, and an append-only movement ledger.
  Vaccination bookings and items used at a visit both deduct stock.
- **Reports.** Daily, monthly, and yearly figures for money and appointments.
- **Notifications.** Upcoming visits, new patients, expiring insurance, low
  stock, and payments due.
- **Audit trail.** A log of who changed what, recording only the fields an
  update actually sent.

## What each role can do

| | Administrator | Secretary | Doctor |
| --- | --- | --- | --- |
| Dashboard | Yes | Yes | Yes |
| Book and cancel appointments | Yes | Yes | No |
| Edit appointments, check patients in | Yes | Yes | Yes |
| Take payment | Yes | Yes | No |
| Complete a visit | Yes | No | Yes |
| Clinical notes, diagnosis, prescriptions | No | No | Yes |
| Register and edit patients | Yes | Yes | Read only |
| Remove a patient | Yes | No | No |
| Doctors | Add, edit, remove | Read only | Read only |
| Packages | Manage and sell | Sell | Read only |
| Inventory | Full | Read only | Read only, records items used |
| Reports | Yes | Yes | No |
| Audit trail | Yes | No | No |

Administrators do not write clinical notes on purpose: findings and
prescriptions belong to the doctor who saw the patient.

## Tech stack

- **API** (`apps/api`): NestJS 11, Prisma 7 with the `pg` driver adapter,
  PostgreSQL 16, JWT, Argon2, class-validator, Jest and Supertest for
  end-to-end tests.
- **Web** (`apps/web`): Next.js 15 (App Router), React 19, Tailwind CSS 4,
  TypeScript.
- **Monorepo:** pnpm workspaces (pnpm 9.15.4 is pinned).
- **Storage:** patient documents go to local disk, or to Vercel Blob when
  `BLOB_READ_WRITE_TOKEN` is set.

## Getting started

You need Node.js 22+, pnpm 9+, and PostgreSQL 16+ with a UTF-8 database and
the `pgcrypto` and `citext` extensions. Docker Compose can start the database
for you.

```bash
cp .env.example .env
# Set POSTGRES_PASSWORD and put the same password in DATABASE_URL.
# Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (openssl rand -hex 48).
cp .env apps/api/.env          # the API and the Prisma CLI read this copy

docker compose up -d           # PostgreSQL 16 (and Redis, which the API does not use yet)
corepack enable
pnpm install

cd apps/api
pnpm prisma:generate           # generates the Prisma client (required after cloning)
pnpm prisma:deploy             # applies migrations
npx prisma db seed             # two demo providers with six months of history
cd ../..

pnpm dev                       # web on :3000, API on :4000
```

Open `http://localhost:3000/app`. API health check:
`curl http://localhost:4000/v1/health`.

Without Docker, create the database user and database from `.env` yourself,
then run `infra/postgres/init/01-extensions.sql` as a superuser.

### Environment variables

Named in `.env.example`: `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`,
`API_PORT`, `NODE_ENV`, `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`,
`JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `WEB_ORIGIN`, the
`THROTTLE_*` rate limits, `NEXT_PUBLIC_API_URL`, and `DEMO_MODE`.

`DEMO_MODE=true` shows the demo accounts on the login screen. Use it only
locally.

### Demo accounts (local seed)

The seed creates two providers. The password for every seeded account is
`MedLite2026!` unless you set `SEED_PASSWORD`.

| Provider | Role | Email |
| --- | --- | --- |
| Care Clinic (Cairo) | Administrator | `admin@care-clinic.test` |
| Care Clinic | Secretary | `secretary@care-clinic.test` |
| Care Clinic | Doctor | `sara.nabil@care-clinic.test` |
| Nile Medical Center (Alexandria) | Administrator | `admin@nile-medical.test` |
| Nile Medical Center | Secretary | `secretary@nile-medical.test` |
| Nile Medical Center | Doctor | `laila.abdel.rahman@nile-medical.test` |

Sign in as each provider to see that they share nothing.

### Checks

```bash
pnpm typecheck                 # both apps
cd apps/api && pnpm test:e2e   # needs the seeded database; restores what it changes
```

## Project structure

```
apps/api     NestJS API, routes under /v1, Prisma schema and migrations
apps/web     Next.js web app, served under the /app base path
docs/        Development and security notes, plus older status logs
infra/       Database init script and old server configs
```

The `index.html` and `src/` folder at the root are an early static prototype,
not the app.

## Status

Not built yet:

- A screen to edit doctor schedules. Schedules are enforced on every booking.
- Screens for user management and provider settings. The permissions exist,
  but there are no pages for them.
- The Patients page and the reservation detail panel do not show diagnosis or
  vitals yet.

## Documentation

- [Development](docs/DEVELOPMENT.md): setup, commands, database workflow
- [Security](docs/SECURITY.md): controls implemented, and what is not
- [Status](docs/STATUS.md) and [Project log](docs/PROJECT-LOG.md): history
  from before the web app was built

## License

MIT, Sherif Mohamed Samir. See [LICENSE](LICENSE).
