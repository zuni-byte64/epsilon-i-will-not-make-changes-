-- Tests for migration 005 (forms without a CAPTCHA). Every block must print PASS.
\set ON_ERROR_STOP 1

-- The IP is read only from headers the Supabase proxy controls.
do $$
begin
  perform set_config('request.headers', '{"x-forwarded-for":"6.6.6.6, 203.0.113.70"}', true);
  assert private.request_ip() = '203.0.113.70', 'last xff entry: ' || coalesce(private.request_ip(), 'null');
  perform set_config('request.headers', '{"cf-connecting-ip":"198.51.100.77","x-forwarded-for":"6.6.6.6"}', true);
  assert private.request_ip() = '198.51.100.77';
  perform set_config('request.headers', 'not json', true);
  assert private.request_ip() is null;
  perform set_config('request.headers', '', true);
  assert private.request_ip() is null;
  raise notice 'PASS IP taken from cf-connecting-ip / last X-Forwarded-For only; bad headers are harmless';
end $$;

set role anon;
set request.jwt.claims = '{"role":"anon"}';

do $$
declare r jsonb; i int; n int;
begin
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.80"}', true);
  r := public.submit_registration_public(test_helpers.team('public@test.dev', '30000000-0000-4000-8000-000000000001'));
  assert r->>'ok' = 'true' and r->>'id' ~ '^EPS27-', 'public submit: ' || r::text;
  raise notice 'PASS anon can register a team without a CAPTCHA -> %', r->>'id';

  r := public.submit_registration_public(test_helpers.team('public@test.dev', '30000000-0000-4000-8000-000000000001'));
  assert r->>'retry' = 'true', 'retry: ' || r::text;
  r := public.submit_registration_public(test_helpers.team('PUBLIC@test.dev', '30000000-0000-4000-8000-000000000002'));
  assert r->>'code' = 'DUPLICATE', 'dup: ' || r::text;
  raise notice 'PASS retries return the same ID; duplicate captain email refused';

  r := public.submit_registration_public(test_helpers.team('small@test.dev', gen_random_uuid()::text, 3));
  assert r->>'code' = 'VALIDATION' and r->>'field' = 'members', 'team of 4: ' || r::text;
  r := public.submit_registration_public(test_helpers.team('m5@test.dev', gen_random_uuid()::text)
        || '{"modules":["mecha-forge","binary-breakdown","neural-paradox","cosmic-aftermath","logical-labyrinth"]}');
  assert r->>'ok' = 'false' and r->>'field' = 'modules', '5 modules: ' || r::text;
  r := public.submit_registration_public(test_helpers.team('c@test.dev', gen_random_uuid()::text) || '{"agree_terms":false}');
  assert r->>'code' = 'VALIDATION', 'consent: ' || r::text;
  r := public.submit_registration_public(test_helpers.team('x@test.dev', gen_random_uuid()::text) || '{"is_admin":true}');
  assert r->>'code' = 'INVALID', 'unknown field: ' || r::text;
  raise notice 'PASS same strict validation (team size, max 4 modules, consent, unknown fields)';

  r := public.submit_ambassador_public(test_helpers.amb('amb.public@test.dev', '30000000-0000-4000-8000-000000000003'));
  assert r->>'ok' = 'true', 'amb: ' || r::text;
  raise notice 'PASS ambassador application without a CAPTCHA';

  -- Rate limit: changing the (client-controlled) first XFF entry does not help.
  for i in 1..12 loop
    perform set_config('request.headers', format('{"x-forwarded-for":"10.0.0.%s, 203.0.113.90"}', i), true);
    r := public.submit_registration_public('{}'::jsonb);
  end loop;
  perform set_config('request.headers', '{"x-forwarded-for":"10.9.9.9, 203.0.113.90"}', true);
  r := public.submit_registration_public(test_helpers.team('late@test.dev', gen_random_uuid()::text));
  assert r->>'code' = 'RATE_LIMITED', 'rate: ' || r::text;
  raise notice 'PASS rate limit applies; spoofing the first X-Forwarded-For entry does not bypass it';

  begin
    perform public.submit_registration_v2(test_helpers.team('v2@test.dev', gen_random_uuid()::text), '1.2.3.4');
    raise exception 'FAIL anon v2';
  exception when insufficient_privilege then
    raise notice 'PASS anon still cannot call the v2 function or choose its own IP';
  end;
end $$;

reset role;
update public.form_windows set closes_at = now() - interval '1 minute' where form = 'registration';
set role anon;
do $$
declare r jsonb;
begin
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.95"}', true);
  r := public.submit_registration_public(test_helpers.team('afterdeadline@test.dev', gen_random_uuid()::text));
  assert r->>'code' = 'CLOSED', 'closed: ' || r::text;
  raise notice 'PASS deadline still enforced without a CAPTCHA';
end $$;
reset role;
update public.form_windows set closes_at = null where form = 'registration';
\echo ALL PUBLIC-SUBMIT TESTS PASSED
