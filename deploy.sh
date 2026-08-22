#!/usr/bin/env bash
#
# Build and restart MedLite on this server.
#
# The application is not a set of static files: the web app is server-rendered
# and the API is a long-running process, so deploying means building both and
# restarting their services — not copying anything into a web root.
set -euo pipefail

APP_DIR="/root/nabta-provider"
cd "$APP_DIR"

echo "[1/5] Installing dependencies…"
pnpm install --frozen-lockfile

echo "[2/5] Applying database migrations…"
cd apps/api
pnpm prisma:generate
pnpm prisma:deploy
cd "$APP_DIR"

echo "[3/5] Building…"
pnpm --filter @medlite/api build
cd apps/web
NODE_OPTIONS=--max-old-space-size=760 pnpm build
# The standalone server does not include static assets; they are copied beside it.
cp -r public .next/standalone/apps/web/ 2>/dev/null || true
cp -r .next/static .next/standalone/apps/web/.next/
cd "$APP_DIR"

echo "[4/5] Restarting services…"
systemctl restart medlite-api medlite-web
sleep 6

echo "[5/5] Verifying…"
systemctl is-active medlite-api medlite-web
curl -fsS http://127.0.0.1:4000/v1/health && echo
curl -s -o /dev/null -w 'https://teamorion.tech/app/login -> %{http_code}\n' https://teamorion.tech/app/login
