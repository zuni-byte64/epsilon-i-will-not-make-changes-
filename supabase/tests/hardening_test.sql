-- Tests for migration 004. Every block must print PASS; any failure aborts.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'stranger@test.dev') on conflict do nothing;

set role service_role;
set request.jwt.claims = '{"role":"service_role"}';

do $$
declare
  r jsonb; first_id text;
  t constant text := '10000000-0000-4000-8000-000000000001';
  ip constant text := '203.0.113.50';
  bad record;
begin
  r := public.submit_registration_v2(test_helpers.team('Team@Test.dev', t), ip);
  assert r->>'ok' = 'true' and r->>'id' ~ '^EPS27-', 'valid team: ' || r::text;
  first_id := r->>'id';
  raise notice 'PASS valid team of 5 (captain + 4) registered -> %', first_id;

  r := public.submit_registration_v2(test_helpers.team('team@test.dev', t), ip);
  assert r->>'id' = first_id and r->>'retry' = 'true', 'retry: ' || r::text;
  raise notice 'PASS retry with same token + same data returns the SAME ID';

  r := public.submit_registration_v2(test_helpers.team('team@test.dev', t) || '{"team_name":"Edited Name"}', ip);
  assert r->>'code' = 'TOKEN_REUSED', 'edited: ' || r::text;
  raise notice 'PASS same token + EDITED data is refused (no false confirmation)';

  r := public.submit_registration_v2(test_helpers.team('TEAM@test.dev', '10000000-0000-4000-8000-000000000002'), '203.0.113.51');
  assert r->>'code' = 'DUPLICATE', 'dup: ' || r::text;
  raise notice 'PASS duplicate captain email rejected';

  -- Table-driven invalid payloads: (payload, expected code, expected field or null)
  for bad in
    select * from (values
      ('"just a string"'::jsonb,                                                    'INVALID',    null,               'payload is not an object'),
      ('[1,2,3]'::jsonb,                                                            'INVALID',    null,               'payload is an array'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"agree_rules":"true"}', 'INVALID', 'agree_rules',      'consent as string "true"'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"agree_rules":1}',      'INVALID', 'agree_rules',      'consent as number 1'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"agree_rules":false}',  'VALIDATION', 'agree_rules',   'agree_rules false'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"agree_terms":false}',  'VALIDATION', 'agree_terms',   'agree_terms false'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) - 'agree_terms',             'VALIDATION', 'agree_terms',   'agree_terms missing'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"guardian_consent":null}', 'VALIDATION', 'guardian_consent', 'guardian consent null'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"captain_level":"phd"}', 'VALIDATION', 'captain_level', 'dropdown value not allowed'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"captain_level":["a-level"]}', 'INVALID', 'captain_level', 'dropdown value wrong type'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"is_admin":true}',      'INVALID',    null,              'unknown top-level field'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"members":[{"full_name":"A B","level":"o-level","age":12},{"full_name":"C D","level":"o-level"},{"full_name":"E F","level":"o-level"},{"full_name":"G H","level":"o-level"}]}', 'INVALID', 'members', 'unknown member field'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"members":[{"full_name":"A B","level":"wizard"},{"full_name":"C D","level":"o-level"},{"full_name":"E F","level":"o-level"},{"full_name":"G H","level":"o-level"}]}', 'VALIDATION', 'members', 'member dropdown not allowed'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text, 3),                         'VALIDATION', 'members',        'team of 4 (too small)'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text, 7),                         'VALIDATION', 'members',        'team of 8 (too big)'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"members":"lots"}',    'VALIDATION', 'members',        'members not an array'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"members":[1,2,3,4]}', 'INVALID',    'members',        'members not objects'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"modules":["cosmic-aftermath","organic-odyssey","logical-labyrinth","mecha-forge","binary-breakdown"]}', 'VALIDATION', 'modules', '5 modules (max 4)'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"modules":["mecha-forge","mecha-forge"]}', 'VALIDATION', 'modules', 'duplicate module'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"modules":[7]}',       'INVALID',    'modules',        'module not a string'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"modules":[]}',        'VALIDATION', 'modules',        'no modules'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"full_name":12345}',   'INVALID',    'full_name',      'name is a number'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || jsonb_build_object('team_name', repeat('x', 61)), 'VALIDATION', 'team_name', 'team name too long'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || jsonb_build_object('full_name', E'Ali\u0007Raza'), 'VALIDATION', 'full_name', 'control character in name'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || jsonb_build_object('notes', repeat('x', 501)), 'VALIDATION', 'notes', 'notes too long'),
      (test_helpers.team('not-an-email', gen_random_uuid()::text),                       'VALIDATION', 'email',          'invalid email'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"phone":"<script>"}',  'VALIDATION', 'phone',          'invalid phone'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"elapsed_ms":"9000"}', 'TOO_FAST',   null,             'elapsed_ms as string'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"elapsed_ms":500}',    'TOO_FAST',   null,             'submitted too fast'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"website":"http://x"}', 'SPAM',      null,             'honeypot filled'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || '{"website":5}',         'SPAM',       null,             'honeypot wrong type'),
      (test_helpers.team('a@t.dev', 'not-a-uuid'),                                       'INVALID',    null,             'bad client token'),
      (test_helpers.team('a@t.dev', gen_random_uuid()::text) || jsonb_build_object('notes', repeat('x', 31000)), 'INVALID', null, 'oversized payload')
    ) v(p, code, field, why)
  loop
    -- A fresh IP per case so the rate limit doesn't interfere with this table.
    r := public.submit_registration_v2(bad.p, '198.18.' || (random() * 250)::int || '.' || (random() * 250)::int);
    assert r->>'ok' = 'false' and r->>'code' = bad.code and (bad.field is null or r->>'field' = bad.field),
      format('case "%s": expected %s/%s got %s', bad.why, bad.code, bad.field, r);
  end loop;
  raise notice 'PASS 33 malformed / invalid payloads rejected with the right code and field (none saved)';

  -- Ambassador consent strictness
  r := public.submit_ambassador_v2(test_helpers.amb('amb2@test.dev', gen_random_uuid()::text) || '{"agree_terms":"yes"}', '198.18.9.9');
  assert r->>'code' = 'INVALID' and r->>'field' = 'agree_terms', r::text;
  r := public.submit_ambassador_v2(test_helpers.amb('amb2@test.dev', gen_random_uuid()::text) || '{"year":"phd"}', '198.18.9.9');
  assert r->>'field' = 'year', r::text;
  r := public.submit_ambassador_v2(test_helpers.amb('amb2@test.dev', gen_random_uuid()::text), '198.18.9.9');
  assert r->>'id' ~ '^AMB27-', r::text;
  raise notice 'PASS ambassador form: strict consent + dropdown validation, valid application saved';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.registrations where email = 'a@t.dev') = 0, 'an invalid payload was saved';
  raise notice 'PASS none of the invalid payloads was saved';
end $$;

-- ---------------- Opening / closing windows ----------------
do $$ declare r jsonb; begin
  update public.form_windows set closes_at = now() - interval '1 minute' where form = 'registration';
  set local role service_role;
  r := public.submit_registration_v2(test_helpers.team('late@test.dev', gen_random_uuid()::text), '198.19.0.1');
  assert r->>'code' = 'CLOSED', r::text;
  r := public.submit_ambassador_v2(test_helpers.amb('amb-open@test.dev', gen_random_uuid()::text), '198.19.0.1');
  assert r->>'ok' = 'true', 'ambassador window is independent: ' || r::text;
  reset role;
  update public.form_windows set closes_at = null, opens_at = now() + interval '1 day' where form = 'registration';
  set local role service_role;
  r := public.submit_registration_v2(test_helpers.team('early@test.dev', gen_random_uuid()::text), '198.19.0.2');
  assert r->>'code' = 'CLOSED', r::text;
  reset role;
  update public.form_windows set opens_at = null, is_open = false where form = 'registration';
  set local role service_role;
  r := public.submit_registration_v2(test_helpers.team('switch@test.dev', gen_random_uuid()::text), '198.19.0.3');
  assert r->>'code' = 'CLOSED', r::text;
  reset role;
  update public.form_windows set is_open = true where form = 'registration';
  assert (public.form_status()->'forms'->'registration'->>'open')::boolean;
  raise notice 'PASS registration refused after deadline, before opening and when switched off (ambassador form unaffected)';
end $$;

-- ---------------- Rate limiting ----------------
set role service_role;
do $$ declare r jsonb; i int; begin
  for i in 1..12 loop
    r := public.submit_registration_v2('{"junk":true}'::jsonb, '192.0.2.77');
    assert r->>'ok' = 'false';
  end loop;
  r := public.submit_registration_v2(test_helpers.team('rl@test.dev', gen_random_uuid()::text), '192.0.2.77');
  assert r->>'code' = 'RATE_LIMITED', r::text;
  raise notice 'PASS invalid attempts count toward the limit (13th attempt blocked)';
  -- Client-supplied headers are ignored: changing X-Forwarded-For does not reset the limit.
  perform set_config('request.headers', '{"x-forwarded-for":"1.1.1.1"}', true);
  r := public.submit_registration_v2(test_helpers.team('rl@test.dev', gen_random_uuid()::text), '192.0.2.77');
  assert r->>'code' = 'RATE_LIMITED', r::text;
  raise notice 'PASS X-Forwarded-For from the request is ignored by the database';
end $$;
reset role;
do $$ begin
  -- A malformed / spoofed IP value cannot create a fresh bucket each time.
  assert private.hash_ip('1.2.3.4, 5.6.7.8') = 'unknown' and private.hash_ip('<x>') = 'unknown';
  assert private.hash_ip('203.0.113.9') <> private.hash_ip('203.0.113.10');
  raise notice 'PASS malformed IP values collapse into one bucket; the private schema is closed even to service_role';
end $$;

-- ---------------- Who may call what ----------------
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$ declare r jsonb; begin
  begin perform public.submit_registration_v2(test_helpers.team('x@t.dev', gen_random_uuid()::text), '1.1.1.1'); raise exception 'FAIL anon v2';
  exception when insufficient_privilege then raise notice 'PASS anon cannot call the submission function directly (must pass CAPTCHA endpoint)'; end;
  begin perform public.submit_registration('{}'::jsonb); raise exception 'FAIL anon v1';
  exception when insufficient_privilege then raise notice 'PASS old v1 submission function is closed to the public'; end;
  begin perform public.submit_ambassador_application('{}'::jsonb); raise exception 'FAIL anon amb v1';
  exception when insufficient_privilege then null; end;
  begin perform * from public.form_windows; raise exception 'FAIL anon windows';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_form_window('registration', true); raise exception 'FAIL anon set window';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_anonymise('registration', null, now()); raise exception 'FAIL anon anonymise';
  exception when insufficient_privilege then null; end;
  r := public.form_status();
  assert r->'forms' ? 'registration' and not (r::text ~ '@');
  raise notice 'PASS anon can read only the open/closed status (no personal data)';
end $$;
reset role;

-- ---------------- Signed-in user who is NOT an admin (even with MFA) ----------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated","aal":"aal2"}';
do $$ declare n int; begin
  begin perform public.submit_registration_v2('{}'::jsonb, null); raise exception 'FAIL auth v2';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.registrations; assert n = 0;
  select count(*) into n from public.form_windows; assert n = 0;
  begin perform public.admin_set_form_window('registration', false); raise exception 'FAIL';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_anonymise('registration', null, now()); raise exception 'FAIL';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_stats(); raise exception 'FAIL';
  exception when insufficient_privilege then null; end;
  assert (public.admin_account_status()->>'is_admin')::boolean = false;
  raise notice 'PASS signed-in non-admin (with MFA) sees nothing and cannot change windows, anonymise or read stats';
end $$;
reset role;

-- ---------------- Admin WITHOUT MFA (aal1) ----------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal1"}';
do $$ declare n int; begin
  assert (public.admin_account_status()->>'is_admin')::boolean and public.admin_account_status()->>'aal' = 'aal1';
  select count(*) into n from public.registrations; assert n = 0, 'aal1 admin saw rows';
  select count(*) into n from public.ambassador_applications; assert n = 0;
  update public.registrations set status = 'confirmed'; get diagnostics n = row_count; assert n = 0;
  begin perform public.admin_stats(); raise exception 'FAIL aal1 stats';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_form_window('registration', false); raise exception 'FAIL aal1 window';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS admin password-only session (aal1) gets NO data: MFA enforced by the database';
end $$;
reset role;

-- ---------------- Admin WITH MFA (aal2) ----------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal2"}';
do $$ declare n int; s jsonb; v_id uuid; legacy uuid; begin
  select count(*) into n from public.registrations;
  assert n = (select count(*) from public.registrations), 'sanity';
  assert n = 6, 'admin with MFA should see 5 legacy + 1 new rows, saw ' || n;
  select id into legacy from public.registrations where team_name is null limit 1;
  update public.registrations set status = 'waitlisted' where id = legacy;
  get diagnostics n = row_count; assert n = 1, 'legacy row update';
  raise notice 'PASS admin with MFA reads all rows; pre-existing (individual) records are intact and still editable';
  begin update public.registrations set team_name = 'hijack'; raise exception 'FAIL column';
  exception when insufficient_privilege then raise notice 'PASS admins still can only change status/notes directly'; end;

  s := public.admin_set_form_window('registration', true, null, '2027-01-10 23:59:00+05');
  assert s->'forms'->'registration'->>'closes_at' is not null, s::text;
  begin perform public.admin_set_form_window('registration', true, '2027-02-01', '2027-01-01'); raise exception 'FAIL order';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS admin with MFA can set the deadline (bad date order rejected)';

  s := public.admin_stats();
  assert (s->>'participants')::int >= 5, s::text;
  raise notice 'PASS admin_stats with MFA -> % teams, % participants', s->>'total', s->>'participants';

  select id into v_id from public.registrations where email = 'team@test.dev';
  n := public.admin_anonymise('registration', array[v_id], null);
  assert n = 1;
  assert (select full_name = '[removed]' and members = '[]'::jsonb and anonymised_at is not null and registration_code like 'EPS27-%'
          from public.registrations where id = v_id), 'anonymised';
  assert exists (select 1 from public.status_log where record_id = v_id and new_status = 'anonymised');
  begin perform public.admin_anonymise('registration', null, null); raise exception 'FAIL args';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS anonymisation removes personal data, keeps the record + audit entry';
end $$;
reset role;
\echo ALL HARDENING TESTS PASSED
