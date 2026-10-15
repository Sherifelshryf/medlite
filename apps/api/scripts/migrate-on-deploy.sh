#!/bin/sh
# Applies pending migrations during a Vercel production build, so the schema
# and the code that needs it go live together.
#
# Preview builds never migrate: they would change the production database for
# a branch that may never merge. A build with no database connected skips the
# step rather than failing, so the app can be deployed before its database
# exists; it will not work until one is connected and it is redeployed.
set -e

if [ "$VERCEL_ENV" != "production" ]; then
  echo "migrate-on-deploy: not a production build, skipping migrations"
  exit 0
fi

if [ -z "$DATABASE_URL_UNPOOLED" ] && [ -z "$DATABASE_URL" ]; then
  echo "migrate-on-deploy: WARNING no DATABASE_URL is set, skipping migrations"
  exit 0
fi

prisma migrate deploy

# A fresh database gets its first data here; see seed-if-empty.cjs.
if [ -n "$SEED_PASSWORD" ]; then
  node scripts/seed-if-empty.cjs
fi
