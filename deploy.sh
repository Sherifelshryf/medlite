#!/usr/bin/env bash
set -euo pipefail

echo "=========================================================="
echo " Nabta Medical Provider System - Production Deployment"
echo " Target Destination: https://teamorion.tech/nabta/"
echo "=========================================================="

APP_DIR="/root/nabta-provider"
WEB_ROOT="/var/www/nabta-provider"

cd "$APP_DIR"

echo "[1/5] Installing dependencies..."
if command -v bun &> /dev/null; then
    bun install
elif command -v pnpm &> /dev/null; then
    pnpm install
else
    npm install
fi

echo "[2/5] Building production bundle..."
if command -v bun &> /dev/null; then
    bun run build
else
    npm run build
fi

echo "[3/5] Deploying static bundle to $WEB_ROOT..."
mkdir -p "$WEB_ROOT"
if [ -d "dist" ]; then
    cp -r dist/* "$WEB_ROOT/"
elif [ -d "out" ]; then
    cp -r out/* "$WEB_ROOT/"
else
    cp -r * "$WEB_ROOT/"
fi
chmod -R 755 "$WEB_ROOT"

echo "[4/5] Testing Nginx configuration and reloading..."
nginx -t
systemctl reload nginx

echo "[5/5] Verifying live deployment..."
curl -s -I https://teamorion.tech/nabta/ | head -n 5

echo "=========================================================="
echo " Deployment completed! Visit: https://teamorion.tech/nabta/"
echo "=========================================================="
