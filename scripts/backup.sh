#!/usr/bin/env bash
# Dumps the untitled database to backups/ (git-ignored). Keeps the 30 most recent.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a
mkdir -p backups
out="backups/untitled-$(date +%Y%m%d-%H%M%S).sql.gz"
pg_dump --no-owner --clean --if-exists "$DATABASE_URL" | gzip > "$out"
chmod 600 "$out"
ls -1t backups/*.sql.gz | tail -n +31 | xargs -I{} rm -- {} 2>/dev/null || true
echo "Backup written to $out"
echo "Restore: gunzip -c $out | psql \"\$DATABASE_URL\""
