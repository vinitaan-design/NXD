#!/usr/bin/env bash
# Applies every migration to an empty Postgres database and runs the SQL tests.
# Needs psql and a scratch database URL, e.g.
#   DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db
# Never point this at the live Supabase database.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL to a scratch Postgres database}"
case "$DATABASE_URL" in *supabase.co*|*supabase.com*) echo "Refusing to run against Supabase" >&2; exit 1;; esac

dir="$(cd "$(dirname "$0")/.." && pwd)"
run() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f "$1" > /dev/null; }

run "$dir/tests/00_stubs.sql"
for f in "$dir"/migrations/*.sql; do echo "migrate $(basename "$f")"; run "$f"; done
# Migrations must be safe to run twice.
for f in "$dir"/migrations/*.sql; do run "$f"; done
for f in "$dir"/tests/*_test.sql; do
  echo "test $(basename "$f")"
  psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f "$f" > /dev/null
done
