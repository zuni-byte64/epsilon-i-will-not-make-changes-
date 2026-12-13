#!/usr/bin/env bash
# Runs all migrations + security tests on a throwaway local PostgreSQL.
# Requires PostgreSQL 14+ server binaries. Must NOT run as root (Postgres refuses).
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)
[ -n "$BIN" ] || BIN=$(dirname "$(command -v initdb)")
DIR=$(mktemp -d)
"$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
"$BIN/pg_ctl" -D "$DIR/data" -o "-p 54329 -k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null
trap '"$BIN/pg_ctl" -D "$DIR/data" stop -m fast >/dev/null; rm -rf "$DIR"' EXIT
PSQL="psql -h $DIR -p 54329 -U postgres -d epsilon -v ON_ERROR_STOP=1 -q"
psql -h "$DIR" -p 54329 -U postgres -q -c 'create database epsilon'
quiet() { grep -v -E 'NOTICE:  (relation|policy|trigger|schema|extension|column) .* (already exists|does not exist)' || true; }
notices() { sed -E 's/^psql:[^ ]* (NOTICE|WARNING):  /  /'; }

$PSQL -f supabase/tests/supabase_stub.sql 2>&1 | quiet
echo "== Applying migrations 001-003 (state before the hardening migration)"
for f in supabase/migrations/2026120800000*.sql; do $PSQL -f "$f" 2>&1 | quiet; done
echo "== v1 security tests"
$PSQL -f supabase/tests/rls_test.sql 2>&1 | notices
before=$($PSQL -At -c 'select count(*) from public.registrations')

echo "== Applying migration 004 twice (must be re-runnable)"
$PSQL -f supabase/migrations/20261209000004_hardening.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261209000004_hardening.sql 2>&1 | quiet
after=$($PSQL -At -c 'select count(*) from public.registrations')
[ "$before" = "$after" ] || { echo "FAIL: migration changed row count $before -> $after"; exit 1; }
echo "  PASS migration 004 kept all $after existing registration rows"

$PSQL -f supabase/tests/helpers.sql
echo "== Hardening tests"
$PSQL -f supabase/tests/hardening_test.sql 2>&1 | notices
echo "== Concurrency tests"
supabase/tests/concurrency.sh "$PSQL"
echo "== Migration 005 (forms without CAPTCHA), applied twice"
$PSQL -f supabase/migrations/20261210000005_public_submit.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261210000005_public_submit.sql 2>&1 | quiet
$PSQL -f supabase/tests/public_submit_test.sql 2>&1 | notices
echo "== Migration 006 (team leader wording, levels up to A Level), applied twice"
$PSQL -f supabase/migrations/20261210000006_team_leader_levels.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261210000006_team_leader_levels.sql 2>&1 | quiet
$PSQL -f supabase/tests/levels_test.sql 2>&1 | notices
echo "== Migration 007 (Epsilon VII: participant uniqueness, member contacts, deadline), applied twice"
before=$($PSQL -At -c 'select count(*) from public.registrations')
$PSQL -f supabase/migrations/20261210000007_epsilon_vii_registration.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261210000007_epsilon_vii_registration.sql 2>&1 | quiet
after=$($PSQL -At -c 'select count(*) from public.registrations')
[ "$before" = "$after" ] || { echo "FAIL: migration 007 changed row count $before -> $after"; exit 1; }
echo "  PASS migration 007 kept all $after existing registration rows"
$PSQL -f supabase/tests/participants_test.sql 2>&1 | notices
echo "== Concurrency tests (Epsilon VII)"
supabase/tests/concurrency_v7.sh "$PSQL"
echo "== Migration 008 (accounts required, Lower than O-Level, Google Sheets export), applied twice"
before=$($PSQL -At -c 'select count(*) from public.registrations')
$PSQL -f supabase/migrations/20261211000008_accounts_levels_sheets.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261211000008_accounts_levels_sheets.sql 2>&1 | quiet
after=$($PSQL -At -c 'select count(*) from public.registrations')
[ "$before" = "$after" ] || { echo "FAIL: migration 008 changed row count $before -> $after"; exit 1; }
echo "  PASS migration 008 kept all $after existing registration rows"
$PSQL -f supabase/tests/accounts_sheets_test.sql 2>&1 | notices
echo "== Migration 009 (Grade 8 / Grade 9), applied twice"
before=$($PSQL -At -c 'select count(*) from public.registrations')
$PSQL -f supabase/migrations/20261211000009_grade_levels.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261211000009_grade_levels.sql 2>&1 | quiet
after=$($PSQL -At -c 'select count(*) from public.registrations')
[ "$before" = "$after" ] || { echo "FAIL: migration 009 changed row count $before -> $after"; exit 1; }
echo "  PASS migration 009 kept all $after existing registration rows"
$PSQL -f supabase/tests/grade_levels_test.sql 2>&1 | notices
echo "== Migration 010 (Pre O Level replaces Grade 8 / Grade 9), applied twice"
before=$($PSQL -At -c 'select count(*) from public.registrations')
$PSQL -f supabase/migrations/20261213000010_pre_o_level.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261213000010_pre_o_level.sql 2>&1 | quiet
after=$($PSQL -At -c 'select count(*) from public.registrations')
[ "$before" = "$after" ] || { echo "FAIL: migration 010 changed row count $before -> $after"; exit 1; }
echo "  PASS migration 010 kept all $after existing registration rows"
$PSQL -f supabase/tests/pre_o_level_test.sql 2>&1 | notices
echo "== Migration 011 (teams of 4-7, up to all 7 modules), applied twice"
before=$($PSQL -At -c 'select count(*) from public.registrations')
$PSQL -f supabase/migrations/20261213000011_team_size_modules.sql 2>&1 | quiet
$PSQL -f supabase/migrations/20261213000011_team_size_modules.sql 2>&1 | quiet
after=$($PSQL -At -c 'select count(*) from public.registrations')
[ "$before" = "$after" ] || { echo "FAIL: migration 011 changed row count $before -> $after"; exit 1; }
echo "  PASS migration 011 kept all $after existing registration rows"
$PSQL -f supabase/tests/team_size_modules_test.sql 2>&1 | notices
echo "ALL DATABASE TESTS PASSED"
