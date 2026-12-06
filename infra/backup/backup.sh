#!/bin/sh
set -eu

TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
BACKUP_DIR="/backups"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
FILENAME="minecolabs_${TIMESTAMP}.sql.gz"
FILEPATH="${BACKUP_DIR}/${FILENAME}"

mkdir -p "${BACKUP_DIR}"

echo "[${TIMESTAMP}] Starting PostgreSQL backup..."
export PGPASSWORD="${POSTGRES_PASSWORD}"
pg_dump \
  -h postgres \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --no-owner \
  --no-acl \
  | gzip -9 > "${FILEPATH}"

chmod 600 "${FILEPATH}"
echo "[${TIMESTAMP}] Created local backup: ${FILEPATH}"

# Optional off-site sync (recommended for operational safety — separate from VPS)
if [ -n "${BACKUP_REMOTE_TARGET:-}" ]; then
  echo "[${TIMESTAMP}] Syncing backup off-site to ${BACKUP_REMOTE_TARGET}..."
  rclone copy "${FILEPATH}" "${BACKUP_REMOTE_TARGET}"
  echo "[${TIMESTAMP}] Off-site sync complete."
fi

# Prune old local backups
find "${BACKUP_DIR}" -type f -name "minecolabs_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
echo "[${TIMESTAMP}] Backup job finished (retention: ${RETENTION_DAYS} days)."
