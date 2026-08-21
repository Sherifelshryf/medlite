# Development guide

## Prerequisites

- Node.js 22+
- pnpm 9+
- Docker with the Compose plugin

## First-time setup

```bash
cp .env.example .env
# Replace every secret. Generate them with: openssl rand -hex 48
# DATABASE_URL must contain the same password as POSTGRES_PASSWORD.

cp .env apps/api/.env    # the API and Prisma CLI read this file

docker compose up -d     # PostgreSQL 16 and Redis 7, bound to 127.0.0.1 only
pnpm install

cd apps/api
pnpm prisma:generate     # generate the Prisma client into src/generated
pnpm prisma:deploy       # apply migrations
npx prisma db seed       # two demo providers with realistic data
```

## Running

```bash
pnpm dev                 # web on :3000, API on :4000
pnpm dev:api             # API only
pnpm dev:web             # web only
```

Health check: `curl http://localhost:4000/v1/health`

## Demo accounts

Password for all seeded users: `MedLite2026!`

| Provider | Administrator | Secretary | Doctors |
| --- | --- | --- | --- |
| Care Clinic (Cairo) | `admin@care-clinic.test` | `secretary@care-clinic.test` | `ahmed.saleh@`, `sara.nabil@`, `mona.mostafa@` |
| Nile Medical Center (Alexandria) | `admin@nile-medical.test` | `secretary@nile-medical.test` | `laila.abdel.rahman@`, `karim.fouad@` |

Doctor addresses use the same provider domain as the row they sit in.

The two providers share no data. That is the point — they are the fixture the
isolation tests run against.

`DEMO_MODE=true` shows these accounts on the login screen. Leave it off
anywhere real.

## Checks

```bash
pnpm typecheck                              # from the repo root
cd apps/api && pnpm test:e2e                # 26 tests: auth + tenant isolation
cd apps/api && pnpm build
```

The e2e suite runs against the real database and expects the seed to have been
applied. It restores anything it changes, so it is safe to re-run.

### Memory note

This server has under 1 GB of RAM. `ts-jest` type-checking on top of the
generated Prisma client exhausts the heap, so the e2e config transpiles without
type-checking and types are verified separately by `pnpm typecheck`. If tests
are ever run on a larger machine this can be relaxed.

## Database workflow

```bash
cd apps/api
pnpm prisma:migrate --name describe_your_change   # create + apply in development
pnpm prisma:deploy                                # apply in production
npx prisma studio                                 # inspect data
```

Prisma 7 keeps the connection URL in `prisma.config.ts` rather than the schema,
and the client is generated into `src/generated/prisma` (git-ignored — run
`prisma:generate` after cloning).

## Conventions

- Table names are snake_case via `@@map`; column names stay camelCase as Prisma
  generates them. All access goes through Prisma, so raw SQL needs quoted
  identifiers: `select "fullName" from patients`.
- Every provider-owned model carries `providerId` with an index, and uniqueness
  is scoped to the provider (`@@unique([providerId, ...])`) rather than global.
