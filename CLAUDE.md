# MedLite — handoff for Claude sessions

Last updated: 2026-10-13. Read this first; it is more current than `docs/STATUS.md`.

## What this is

MedLite is a multi-tenant clinic management app. Its users are providers
(clinics), each with administrators, secretaries, and doctors. Two seeded
providers, **Care Clinic** (Cairo) and **Nile Medical Center** (Alexandria),
must never see each other's data. The UI is in English and Arabic, with full
right-to-left support.

| Path | What |
| --- | --- |
| `apps/api` | NestJS 11 API, Prisma 7 with the `pg` adapter, PostgreSQL. Port 4000, routes under `/v1`. |
| `apps/web` | Next.js 15 (App Router) with Tailwind 4. Port 3000, **basePath `/app`**: open `http://localhost:3000/app`. |
| `docs/` | `DEVELOPMENT.md` (setup and conventions) and `SECURITY.md` are accurate. `STATUS.md` and `PROJECT-LOG.md` are history: they predate the frontend. |
| `index.html`, `src/` | An old static prototype. It is not the app; ignore it. |
| `deploy.sh`, `nginx-teamorion.conf`, `infra/nginx-teamorion.conf` | **Stale.** The `teamorion.tech` domain and its server are gone, so there is no live deployment. |

`README.md` has the role/permission matrix and the demo accounts.

## Getting it running in a fresh environment

There is no `.env` in git. Create one:

```bash
cp .env.example .env
# Set POSTGRES_PASSWORD and put the same password in DATABASE_URL.
# Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET: openssl rand -hex 48
# DEMO_MODE=true shows the demo accounts on the login screen (local only).
cp .env apps/api/.env          # the API and the Prisma CLI read this copy
```

You need PostgreSQL 16+ with a **UTF-8** database (the Arabic text breaks under
other encodings), plus the `pgcrypto` and `citext` extensions.

- **With Docker:** `docker compose up -d`. This also starts Redis, but the API
  does not use Redis today.
- **Without Docker:** install PostgreSQL, then create the user and database
  from `.env`. Then run `infra/postgres/init/01-extensions.sql` against the
  database as a superuser.

Then:

```bash
corepack enable                # pnpm 9.15.4 is pinned in package.json
pnpm install
cd apps/api
pnpm prisma:generate           # client goes to src/generated/prisma (git-ignored, required)
pnpm prisma:deploy             # apply migrations
npx prisma db seed             # two providers, six months of history
cd ../..
pnpm dev                       # web :3000 and api :4000
```

Health check: `curl http://localhost:4000/v1/health`. The demo password for
every seeded user is in `README.md`.

## Checks

```bash
pnpm typecheck                 # both apps; run it after every change
cd apps/api && pnpm test:e2e   # needs the seeded database; restores what it changes
```

## Conventions and gotchas

- **Don't run Prettier over whole files.** The repo has no Prettier config, so
  defaults rewrap everything. Match the surrounding style by hand.
- Comments explain *why* (see any service file). Keep that density and tone.
- Every provider-owned row carries `providerId`, and every query is scoped to
  the caller's token. Another tenant's record returns **404, not 403**. Any
  new query must keep this.
- Permissions live in `apps/api/src/common/permissions.catalogue.ts`.
  Administrators deliberately lack `appointment:clinical`: clinical notes
  belong to the doctor who saw the patient.
- Prisma Decimals reach the web app as strings (see `apps/web/lib/types.ts`).
- Web calls the API only from the server (`apps/web/lib/api.ts`). Mutations
  are server actions in each route's `actions.ts`.
- Every user-facing string goes in `apps/web/lib/i18n.ts`, in **both** the
  `en` and `ar` blocks.
- Schema changes: `pnpm prisma:migrate --name <change>` in `apps/api`. Commit
  the migration folder.
- `NEXT_STANDALONE=false pnpm build` skips the standalone bundle. That is only
  needed on Windows without Developer Mode; elsewhere a plain `pnpm build` is
  fine.

## Most recent work (commit f75e700)

On the doctor's **My appointments** page (`apps/web/app/(workspace)/my-clinic/`):

- Each appointment now stores `diagnosis` and optional `heightCm`, `weightKg`,
  `bpSystolic`, and `bpDiastolic`. They are per visit, so the history shows
  trends. Migration: `20261013175913_appointment_diagnosis_and_vitals`.
- **Left column:** a *Medical history* card (`patient-record.tsx`). It shows
  allergies, chronic conditions, blood type, a quick optional vitals form
  (blood pressure typed as `120/80`, BMI calculated), and the last 5 previous
  visits with a "Show all" toggle.
- **Right panel:** a Diagnosis field (`visit-panel.tsx`). It saves with the
  notes and on completion.
- API: `POST /v1/appointments/:id/clinical` takes the new fields. `null` clears
  a vital and an omitted field leaves it unchanged. Blood pressure must be both
  numbers, with systolic higher than diastolic; its two halves are always sent
  together, as numbers or both `null` to clear. Covered by the "diagnosis and
  vitals" block in `apps/api/test/appointments.e2e-spec.ts`.

## Known gaps and good next steps

- Allergies and blood type are captured at registration (the shared
  `components/patient-intake.tsx`) and edited afterwards, with chronic
  conditions, from the Patients page (`patients/medical-details.tsx`), by
  anyone with `patient:update`. Doctors can't edit them: they have
  `patient:view` only. Blood type is limited to the 8 ABO/Rh values
  (`BLOOD_TYPES` in the patient DTO, mirrored in `patient-intake.tsx`).
- The Patients page and the reservations detail panel don't show diagnosis or
  vitals yet.
- There is no screen to edit doctor schedules. The README's "Not built" section
  is also stale: Packages and Reports are built, and
  `(workspace)/module-placeholder.tsx` is unused.
- `README.md`, `deploy.sh`, and the nginx configs still reference
  `teamorion.tech`. There is no hosting yet, so any deployment work starts
  from scratch.
