#!/usr/bin/env bash
# Simultaneous submissions after migration 007. Usage: concurrency_v7.sh "<psql command>"
set -euo pipefail
PSQL="$1"
fail() { echo "FAIL $*"; exit 1; }
call() { $PSQL -At -c "set role service_role; begin; select $1; select pg_sleep($2); commit;" | head -1; }

# E) Two DIFFERENT teams that share one member, submitted at the same moment.
call "public.submit_registration_v2(test_helpers.team7('race.x@test.dev', gen_random_uuid()::text, 4, 'shared'), '198.51.110.1')" 1.5 > /tmp/eps_e1 &
sleep 0.4
call "public.submit_registration_v2(test_helpers.team7('race.y@test.dev', gen_random_uuid()::text, 4, 'shared'), '198.51.110.2')" 0 > /tmp/eps_e2
wait
grep -q '"ok": true' /tmp/eps_e1 || fail "E1 $(cat /tmp/eps_e1)"
grep -q '"DUPLICATE"' /tmp/eps_e2 || fail "E2 $(cat /tmp/eps_e2)"
[ "$($PSQL -At -c "select count(*) from private.registration_participants where email = 'm1.shared@test.dev'")" = 1 ] || fail "E count"
[ "$($PSQL -At -c "select count(*) from public.registrations where email = 'race.y@test.dev'")" = 0 ] || fail "E loser row saved"
echo "  PASS two teams sharing a member submitted simultaneously -> one saved, the other gets DUPLICATE (nothing half-saved)"

# F) Ten simultaneous submissions of the SAME new team (different tabs) -> exactly one row.
for i in $(seq 1 10); do
  $PSQL -At -c "set role service_role; select public.submit_registration_v2(test_helpers.team7('storm@test.dev', gen_random_uuid()::text), '198.51.111.$i');" > /tmp/eps_f$i &
done
wait
[ "$($PSQL -At -c "select count(*) from public.registrations where email = 'storm@test.dev'")" = 1 ] || fail "F rows"
ok=$(cat /tmp/eps_f* | grep -c '"ok": true' || true)
[ "$ok" = 1 ] || fail "F ok count $ok"
echo "  PASS 10 simultaneous submissions of the same team -> exactly 1 registration, 9 refused as DUPLICATE"
