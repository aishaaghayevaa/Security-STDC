#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/backend/.env}"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="${1:-$ROOT_DIR/backups/$STAMP}"
UPLOADS_DIR="${UPLOADS_DIR:-$ROOT_DIR/backend/uploads}"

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

mkdir -p "$BACKUP_DIR"

export PGPASSWORD="$DB_PASS"

echo "Creating PostgreSQL backup in $BACKUP_DIR"

pg_dump \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --format=custom \
  --file="$BACKUP_DIR/database.dump"

pg_dump \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --schema-only \
  --file="$BACKUP_DIR/schema.sql"

psql \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --command="COPY users TO STDOUT WITH CSV HEADER" \
  > "$BACKUP_DIR/users.csv"

psql \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --command="COPY visits TO STDOUT WITH CSV HEADER" \
  > "$BACKUP_DIR/visits.csv"

if [[ -d "$UPLOADS_DIR" ]]; then
  tar -czf "$BACKUP_DIR/uploads.tar.gz" -C "$UPLOADS_DIR" .
fi

cat > "$BACKUP_DIR/manifest.txt" <<EOF
created_at=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
db_host=$DB_HOST
db_port=$DB_PORT
db_name=$DB_NAME
db_user=$DB_USER
uploads_included=$([[ -d "$UPLOADS_DIR" ]] && echo yes || echo no)
files=$(find "$BACKUP_DIR" -maxdepth 1 -type f | wc -l | tr -d ' ')
EOF

(cd "$BACKUP_DIR" && shasum -a 256 ./* > SHA256SUMS.txt)

echo "Backup complete:"
echo "  $BACKUP_DIR/database.dump"
echo "  $BACKUP_DIR/schema.sql"
echo "  $BACKUP_DIR/users.csv"
echo "  $BACKUP_DIR/visits.csv"
if [[ -f "$BACKUP_DIR/uploads.tar.gz" ]]; then
  echo "  $BACKUP_DIR/uploads.tar.gz"
fi
echo "  $BACKUP_DIR/manifest.txt"
echo "  $BACKUP_DIR/SHA256SUMS.txt"
