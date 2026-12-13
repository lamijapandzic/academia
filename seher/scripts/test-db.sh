#!/usr/bin/env bash
# Runs the database integration tests (migrations, RLS, scheduler, push delivery,
# API protections) against a throwaway database created inside TEST_DATABASE_URL's
# server. Needs PostgreSQL 15+ and a role that may CREATE DATABASE.
set -euo pipefail
if [[ -z "${TEST_DATABASE_URL:-}" ]]; then
  echo "Set TEST_DATABASE_URL, e.g. postgres://postgres@localhost:5432/postgres" >&2
  exit 1
fi
exec npx vitest run src/server --testTimeout=20000
