# Database Migration Backup

As of July 30, 2026, the repository contains the latest application code on GitHub, but the live PostgreSQL data still has to be dumped from the running server once that server is reachable again.

## What must be backed up

1. PostgreSQL database contents for `guest_system`
2. Uploaded files from `backend/uploads/`
3. Runtime secrets from `backend/.env`

The app stores visit images on disk and keeps their paths in the database, so a database-only dump is not enough.

## Files already in the repo

- `backend/src/schema.sql`: table and index definitions
- `backend/src/seed.js`: base user seed logic
- `backend/.env.example`: environment template for a new server
- `scripts/backup-db.sh`: creates a migration backup package
- `scripts/restore-db.sh`: restores a backup package on a new server

## Create a full backup on the current server

Run this on the server that currently hosts the live database:

```bash
cd /home/dev/security
bash scripts/backup-db.sh
```

That will create a timestamped folder under `backups/` containing:

- `database.dump`
- `schema.sql`
- `users.csv`
- `visits.csv`
- `uploads.tar.gz` if uploads exist
- `manifest.txt`
- `SHA256SUMS.txt`

## Move the backup to the new server

Copy the entire timestamped `backups/...` folder to the new server.

## Restore on the new server

1. Put the project on the new server.
2. Create `backend/.env` from `backend/.env.example`.
3. Make sure PostgreSQL exists and the target user can create/restore the database.
4. Run:

```bash
cd /path/to/securitystdc
bash scripts/restore-db.sh /path/to/backup-folder
```

## Post-restore verification

Run these checks on the new server:

```bash
PGPASSWORD="$DB_PASS" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM users;"
PGPASSWORD="$DB_PASS" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM visits;"
ls -la backend/uploads | head
```

Then start the backend and test:

- login
- visit creation
- visit list loading
- image rendering from uploads

## Current limitation

The live server at `172.16.3.10` was not reachable from this machine during the July 30, 2026 session, so the actual production data dump has not been captured yet. The code, schema, seed logic, and migration scripts are ready; the remaining step is to run `scripts/backup-db.sh` on the source server once access is restored.
