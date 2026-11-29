#!/usr/bin/env bash
# Runs the migrations and RLS tests against a disposable PostgreSQL database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres scripts/test-db.sh
set -euo pipefail
DB="academia_test_$$"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$ROOT/supabase/tests/00_supabase_shim.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
for f in "$ROOT"/supabase/tests/[1-9]*.test.sql; do
  psql -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
