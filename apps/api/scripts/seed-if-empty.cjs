/**
 * Seeds a production database on its first deploy, and never again.
 *
 * The seed deletes and recreates every appointment, so it must not run
 * against a database that holds real work. This runs it only when the
 * providers table is empty; anything already there, it leaves alone.
 * Builds that do not set SEED_PASSWORD never reach this script.
 */
const { execSync } = require('node:child_process');
const { Client } = require('pg');

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const { rows } = await client.query('SELECT count(*)::int AS n FROM providers');
  await client.end();

  if (rows[0].n > 0) {
    console.log('seed-if-empty: the database already has data, skipping');
    return;
  }

  console.log('seed-if-empty: empty database, seeding');
  execSync('prisma db seed', { stdio: 'inherit' });
}

main().catch((error) => {
  console.error('seed-if-empty:', error);
  process.exit(1);
});
