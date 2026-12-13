-- Tests for migration 006. Every block must print PASS.
\set ON_ERROR_STOP 1
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$
declare r jsonb;
begin
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.120"}', true);
  r := public.submit_registration_public(test_helpers.team('lvl1@test.dev', gen_random_uuid()::text) || '{"captain_level":"undergraduate"}');
  assert r->>'code' = 'VALIDATION' and r->>'field' = 'captain_level', 'undergraduate leader: ' || r::text;
  r := public.submit_registration_public(test_helpers.team('lvl2@test.dev', gen_random_uuid()::text)
        || '{"members":[{"full_name":"A B","level":"other"},{"full_name":"C D","level":"a-level"},{"full_name":"E F","level":"a-level"},{"full_name":"G H","level":"a-level"}]}');
  assert r->>'code' = 'VALIDATION' and r->>'field' = 'members', 'other member: ' || r::text;
  r := public.submit_ambassador_public(test_helpers.amb('lvl3@test.dev', gen_random_uuid()::text) || '{"year":"undergraduate"}');
  assert r->>'code' = 'VALIDATION', 'ambassador undergraduate: ' || r::text;
  r := public.submit_registration_public(test_helpers.team('lvl4@test.dev', gen_random_uuid()::text) || '{"captain_level":"o-level"}');
  assert r->>'ok' = 'true', 'o-level: ' || r::text;
  raise notice 'PASS only O Level / Matric and A Level / Intermediate are accepted (team leader, members, ambassadors)';
end $$;
reset role;
do $$
begin
  assert (select rules::text like '%Team leader''s full name%' from private.form_rules where form = 'registration');
  assert (select version from private.form_rules where form = 'registration') = '2026-12-10';
  raise notice 'PASS labels now say "Team leader"; rules version 2026-12-10';
end $$;
\echo ALL LEVEL TESTS PASSED
