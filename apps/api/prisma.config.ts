import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // Migrations take advisory locks, which a transaction-mode pooler (Neon's
  // default DATABASE_URL) does not support, so prefer the direct connection
  // when the platform provides one. Read leniently: `prisma generate` runs in
  // builds that have no database at all.
  datasource: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? '' },
  migrations: { seed: 'ts-node --compilerOptions {"module":"commonjs"} prisma/seed.ts' },
});
