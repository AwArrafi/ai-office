#!/usr/bin/env sh
# Runs the migration and the RLS tests on a throwaway local Postgres (needs initdb/pg_ctl/psql on PATH).
# The cluster lives in a temp folder, listens on localhost only, and is deleted afterwards.
set -e
here=$(cd "$(dirname "$0")" && pwd)
dir=$(mktemp -d)
port=${PGTEST_PORT:-54329}
trap 'pg_ctl -D "$dir/db" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
initdb -D "$dir/db" -U postgres -A trust -E UTF8 >/dev/null
pg_ctl -D "$dir/db" -o "-p $port -c listen_addresses=localhost" -l "$dir/log" -w start >/dev/null
run() { psql -h localhost -p "$port" -U postgres -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
run -f "$here/auth_stub.sql"
for m in "$here"/../migrations/*.sql; do run -f "$m"; done
# Query results go to /dev/null; the "ok:" / "FAIL:" notices arrive on stderr.
run -f "$here/rls_test.sql" >/dev/null
