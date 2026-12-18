#!/usr/bin/env bash
# CampusConnect AI — restore MongoDB (and optionally uploads) from backup.sh archives.
# Usage:  ./deploy/scripts/restore.sh backups/mongo-<stamp>.archive.gz [backups/uploads-<stamp>.tar.gz]
# WARNING: replaces the current data (mongorestore --drop). Test restores on a staging copy first.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB_ARCHIVE="${1:?path to mongo-*.archive.gz}"
UPLOADS_ARCHIVE="${2:-}"
DC="docker compose --env-file .env.production"
read -r -p "This REPLACES the database with $DB_ARCHIVE. Type RESTORE to continue: " ok
[ "$ok" = "RESTORE" ] || { echo "cancelled"; exit 1; }

echo "[restore] stopping the backend (no writes during restore)"
$DC stop backend
$DC exec -T mongo sh -c 'mongorestore --quiet --drop --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --nsInclude "$MONGO_INITDB_DATABASE.*" --archive --gzip' < "$DB_ARCHIVE"
if [ -n "$UPLOADS_ARCHIVE" ]; then
  echo "[restore] uploads"
  $DC run --rm --no-deps -T --entrypoint sh backend -c 'rm -rf /app/uploads/* && tar xzf - -C /app' < "$UPLOADS_ARCHIVE"
fi
$DC start backend
echo "[restore] done — check https://\$DOMAIN/api/health/ready and sign in"
