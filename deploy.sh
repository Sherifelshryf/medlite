#!/usr/bin/env bash
#
# Static-prototype deploy for https://teamorion.tech/nabta/
#
# NOTE: this only publishes the Phase 0 clickable prototype. The real
# application (apps/web + apps/api) is server-rendered and database-backed;
# it must be deployed as a running process behind Nginx, not copied as files.
set -euo pipefail

APP_DIR="/root/nabta-provider"
WEB_ROOT="/var/www/nabta-provider"
SRC_DIR="$APP_DIR/dist"

if [[ ! -d "$SRC_DIR" ]]; then
    echo "ERROR: no build output at $SRC_DIR." >&2
    echo "Refusing to publish the repository root to a public web root." >&2
    exit 1
fi

echo "[1/3] Publishing $SRC_DIR to $WEB_ROOT ..."
install -d -m 755 "$WEB_ROOT"
rsync -a --delete "$SRC_DIR"/ "$WEB_ROOT"/
chown -R www-data:www-data "$WEB_ROOT"

echo "[2/3] Reloading Nginx ..."
nginx -t
systemctl reload nginx

echo "[3/3] Verifying ..."
curl -s -o /dev/null -w 'https://teamorion.tech/nabta/ -> %{http_code}\n' https://teamorion.tech/nabta/
