#!/usr/bin/env bash
# CampusConnect AI — backup of MongoDB + uploaded media (Docker Compose deployment).
# Usage (from the project root):  ./deploy/scripts/backup.sh [retention-days, default 14]
# Schedule daily, e.g. crontab:   15 2 * * *  cd /opt/campusconnect && ./deploy/scripts/backup.sh >> backups/backup.log 2>&1
# Copy the backups folder OFF the server too (another disk, cloud storage): a backup on the same
# disk does not survive a disk failure.
set -euo pipefail
cd "$(dirname "$0")/../.."
KEEP_DAYS="${1:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p backups
DC="docker compose --env-file .env.production"

echo "[backup] MongoDB → backups/mongo-$STAMP.archive.gz"
# Credentials stay inside the container (its own environment), not on the host command line.
$DC exec -T mongo sh -c 'mongodump --quiet --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db "$MONGO_INITDB_DATABASE" --archive --gzip' > "backups/mongo-$STAMP.archive.gz"

echo "[backup] uploads → backups/uploads-$STAMP.tar.gz"
$DC exec -T backend tar czf - -C /app uploads > "backups/uploads-$STAMP.tar.gz"

# A backup that cannot be read is not a backup: check both archives.
gzip -t "backups/mongo-$STAMP.archive.gz"
gzip -t "backups/uploads-$STAMP.tar.gz"
chmod 600 backups/*-"$STAMP".*

find backups -name 'mongo-*.archive.gz' -mtime +"$KEEP_DAYS" -delete
find backups -name 'uploads-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "[backup] done ($(du -h "backups/mongo-$STAMP.archive.gz" | cut -f1) database, kept $KEEP_DAYS days)"
