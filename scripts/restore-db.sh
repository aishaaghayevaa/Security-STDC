#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/backend/.env}"
BACKUP_DIR="${1:-}"
UPLOADS_DIR="${UPLOADS_DIR:-$ROOT_DIR/backend/uploads}"

if [[ -z "$BACKUP_DIR" ]]; then
  echo "Usage: $0 /absolute/or/relative/path/to/backup-dir" >&2
  exit 1
fi

if [[ ! -f "$BACKUP_DIR/database.dump" ]]; then
  echo "Missing backup file: $BACKUP_DIR/database.dump" >&2
  exit 1
fi

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-guest_system}"
DB_USER="${DB_USER:-guest_user}"
DB_PASS="${DB_PASSWORD:-${DB_PASS:-}}"

if [[ -z "$DB_PASS" ]]; then
  echo "DB_PASS or DB_PASSWORD must be set." >&2
  exit 1
fi

export PGPASSWORD="$DB_PASS"

echo "Ensuring database exists: $DB_NAME"
psql \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname=postgres \
  --command="SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" \
  | grep -q 1 \
  || psql \
    --host="$DB_HOST" \
    --port="$DB_PORT" \
    --username="$DB_USER" \
    --dbname=postgres \
    --command="CREATE DATABASE $DB_NAME"

echo "Restoring PostgreSQL backup from $BACKUP_DIR/database.dump"
pg_restore \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  "$BACKUP_DIR/database.dump"

if [[ -f "$BACKUP_DIR/uploads.tar.gz" ]]; then
  mkdir -p "$UPLOADS_DIR"
  tar -xzf "$BACKUP_DIR/uploads.tar.gz" -C "$UPLOADS_DIR"
fi

echo "Restore complete."
