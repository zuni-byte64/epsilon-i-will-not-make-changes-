#!/usr/bin/env bash
# Simultaneous-submission tests. Usage: concurrency.sh "<psql command>"
set -euo pipefail
PSQL="$1"
call() { # $1 = sql expression returning jsonb, $2 = sleep after (seconds, inside the transaction)
  $PSQL -At -c "set role service_role; begin; select $1; select pg_sleep($2); commit;" | head -1
}
fail() { echo "FAIL $*"; exit 1; }

# A) Same email, different tokens, overlapping transactions -> exactly one row.
call "public.submit_registration_v2(test_helpers.team('race@test.dev','20000000-0000-4000-8000-000000000001'),'198.51.100.201')" 1.5 > /tmp/eps_a1 &
sleep 0.4
call "public.submit_registration_v2(test_helpers.team('race@test.dev','20000000-0000-4000-8000-000000000002'),'198.51.100.202')" 0 > /tmp/eps_a2
wait
grep -q '"ok": true' /tmp/eps_a1 || fail "A1 $(cat /tmp/eps_a1)"
grep -q '"DUPLICATE"' /tmp/eps_a2 || fail "A2 $(cat /tmp/eps_a2)"
[ "$($PSQL -At -c "select count(*) from public.registrations where email='race@test.dev'")" = 1 ] || fail "A count"
echo "  PASS simultaneous different-token submissions with the same email -> 1 row, loser gets DUPLICATE"

# B) Same token + same data at the same time (double click / retry during a slow request).
call "public.submit_registration_v2(test_helpers.team('race2@test.dev','20000000-0000-4000-8000-000000000003'),'198.51.100.203')" 1.5 > /tmp/eps_b1 &
sleep 0.4
call "public.submit_registration_v2(test_helpers.team('race2@test.dev','20000000-0000-4000-8000-000000000003'),'198.51.100.203')" 0 > /tmp/eps_b2
wait
id1=$(grep -o 'EPS27-[A-Z0-9]*' /tmp/eps_b1); id2=$(grep -o 'EPS27-[A-Z0-9]*' /tmp/eps_b2)
[ -n "$id1" ] && [ "$id1" = "$id2" ] || fail "B ids '$id1' '$id2' $(cat /tmp/eps_b2)"
grep -q '"retry": true' /tmp/eps_b2 || fail "B retry flag"
echo "  PASS simultaneous identical retries -> one row, both receive the same ID ($id1)"

# C) Same token, different data at the same time -> second is refused, not falsely confirmed.
call "public.submit_registration_v2(test_helpers.team('race3@test.dev','20000000-0000-4000-8000-000000000004'),'198.51.100.204')" 1.5 > /tmp/eps_c1 &
sleep 0.4
call "public.submit_registration_v2(test_helpers.team('race3@test.dev','20000000-0000-4000-8000-000000000004') || '{\"team_name\":\"Other\"}','198.51.100.204')" 0 > /tmp/eps_c2
wait
grep -q '"TOKEN_REUSED"' /tmp/eps_c2 || fail "C $(cat /tmp/eps_c2)"
echo "  PASS simultaneous same-token edited submission -> TOKEN_REUSED (no wrong confirmation)"

# D) 20 parallel attempts from one IP: the counter must not lose updates.
seq 1 20 | xargs -P 20 -I{} $PSQL -At -c "set role service_role; select public.submit_registration_v2('{\"junk\":1}'::jsonb,'198.51.100.250')" > /dev/null
n=$($PSQL -At -c "select sum(attempts) from private.rate_buckets where ip_hash = private.hash_ip('198.51.100.250')")
[ "$n" = 20 ] || fail "D attempts=$n"
echo "  PASS 20 concurrent attempts counted exactly 20 times (atomic rate limiter)"
rm -f /tmp/eps_a1 /tmp/eps_a2 /tmp/eps_b1 /tmp/eps_b2 /tmp/eps_c1 /tmp/eps_c2
