#!/bin/sh
set -eu
umask 077

TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
BACKUP_DIR="/backups"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
FILENAME="minecolabs_${TIMESTAMP}.sql.gz"
FILEPATH="${BACKUP_DIR}/${FILENAME}"
RAW_DUMP="${BACKUP_DIR}/.${FILENAME}.sql.tmp"
TMP_GZ="${BACKUP_DIR}/.${FILENAME}.tmp"

cleanup() {
  rm -f "${RAW_DUMP}" "${TMP_GZ}"
}
trap cleanup EXIT INT TERM

mkdir -p "${BACKUP_DIR}"

echo "[${TIMESTAMP}] Starting PostgreSQL backup..."
export PGPASSWORD="${POSTGRES_PASSWORD}"
pg_dump \
  -h postgres \
  -U "${POSTGRES_USER}" \
  -d "${POSTGRES_DB}" \
  --no-owner \
  --no-acl \
  -f "${RAW_DUMP}"

if [ ! -s "${RAW_DUMP}" ]; then
  echo "[${TIMESTAMP}] ERROR: pg_dump produced an empty file!" >&2
  exit 1
fi

gzip -9 -c "${RAW_DUMP}" > "${TMP_GZ}"
rm -f "${RAW_DUMP}"

if [ ! -s "${TMP_GZ}" ] || ! gzip -t "${TMP_GZ}"; then
  echo "[${TIMESTAMP}] ERROR: compressed backup failed integrity check!" >&2
  exit 1
fi

chmod 600 "${TMP_GZ}"
mv "${TMP_GZ}" "${FILEPATH}"
echo "[${TIMESTAMP}] Created verified local backup: ${FILEPATH}"

# Optional off-site sync (recommended for operational safety — separate from VPS)
if [ -n "${BACKUP_REMOTE_TARGET:-}" ]; then
  echo "[${TIMESTAMP}] Syncing backup off-site to ${BACKUP_REMOTE_TARGET}..."
  rclone copy "${FILEPATH}" "${BACKUP_REMOTE_TARGET}"
  echo "[${TIMESTAMP}] Off-site sync complete."
fi

# Prune old local backups
find "${BACKUP_DIR}" -type f -name "minecolabs_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
echo "[${TIMESTAMP}] Backup job finished (retention: ${RETENTION_DAYS} days)."
