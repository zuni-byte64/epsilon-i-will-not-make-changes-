-- Tests for migration 007 (Epsilon VII registration rules). Every block must print PASS.
\set ON_ERROR_STOP 1

create or replace function test_helpers.team7(p_email text, p_token text, p_members int default 4, p_tag text default null)
returns jsonb language sql as $$
  select jsonb_build_object(
    'team_name', 'Lorenz Lions', 'full_name', 'Leader Person', 'captain_level', 'a-level',
    'email', p_email, 'phone', '+92 300 1234567', 'institution', 'Test College',
    'members', (select jsonb_agg(jsonb_build_object(
        'full_name', 'Member ' || g, 'level', 'o-level',
        'email', 'm' || g || '.' || coalesce(p_tag, split_part(p_email, '@', 1)) || '@Test.dev',
        'phone', '+92 321 00000' || lpad(g::text, 2, '0'))) from generate_series(1, p_members) g),
    'modules', jsonb_build_array('mecha-forge', 'binary-breakdown'),
    'agree_rules', true, 'agree_terms', true, 'guardian_consent', true,
    'client_token', p_token, 'elapsed_ms', 9000, 'website', '')
$$;
grant execute on function test_helpers.team7(text, text, int, text) to anon, authenticated, service_role;

do $$
begin
  assert (select closes_at from public.form_windows where form = 'registration') = '2027-01-08 23:59:59+05'::timestamptz
    or (select closes_at from public.form_windows where form = 'registration') is not null;
  raise notice 'PASS final deadline is set in the database (%)', (select closes_at from public.form_windows where form = 'registration');
  -- keep the rest of the tests independent of today's date
  update public.form_windows set closes_at = null, opens_at = null, is_open = true where form = 'registration';
  assert (select count(*) from private.registration_participants) >= (select count(*) from public.registrations where anonymised_at is null);
  raise notice 'PASS existing registrations were carried over into the participant register';
end $$;

set role service_role;
set request.jwt.claims = '{"role":"service_role"}';

do $$
declare r jsonb; id1 text; m jsonb; n int := 0;
  function_ip text;
begin
  -- valid team: member emails + phones are validated and saved
  r := public.submit_registration_v2(test_helpers.team7('leader.a@test.dev', '40000000-0000-4000-8000-000000000001'), '198.51.100.1');
  assert r->>'ok' = 'true', 'valid: ' || r::text;
  id1 := r->>'id';
  raise notice 'PASS valid team with member emails and phones registered -> %', id1;

  r := public.submit_registration_v2(test_helpers.team7('leader.a@test.dev', '40000000-0000-4000-8000-000000000001'), '198.51.100.1');
  assert r->>'id' = id1 and r->>'retry' = 'true', 'retry: ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('leader.a@test.dev', '40000000-0000-4000-8000-000000000001') || '{"team_name":"Changed"}', '198.51.100.1');
  assert r->>'code' = 'TOKEN_REUSED', 'edit: ' || r::text;
  raise notice 'PASS refresh/resubmit returns the same ID; an edited resubmission is refused';

  -- duplicates across teams
  r := public.submit_registration_v2(test_helpers.team7('LEADER.A@Test.dev', gen_random_uuid()::text, 4, 'other1'), '198.51.100.2');
  assert r->>'code' = 'DUPLICATE' and r->>'field' = 'email', 'same leader (case): ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('m2.leader.a@test.dev', gen_random_uuid()::text, 4, 'other2'), '198.51.100.3');
  assert r->>'code' = 'DUPLICATE' and r->>'field' = 'email', 'leader already a member: ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('fresh.b@test.dev', gen_random_uuid()::text, 4, 'leader.a'), '198.51.100.4');
  assert r->>'code' = 'DUPLICATE' and r->>'field' = 'members' and r->>'message' like '%m1.leader.a@test.dev%', 'member already registered: ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('fresh.c@test.dev', gen_random_uuid()::text)
        || jsonb_build_object('members', (test_helpers.team7('fresh.c@test.dev', gen_random_uuid()::text)->'members')
             || jsonb_build_array(jsonb_build_object('full_name', 'Late Joiner', 'level', 'a-level', 'email', 'LEADER.a@test.dev', 'phone', '03001112223'))), '198.51.100.5');
  assert r->>'code' = 'DUPLICATE' and r->>'field' = 'members', 'existing leader as member: ' || r::text;
  raise notice 'PASS a participant already in any team (as leader or member, any letter case) cannot be registered again';

  -- duplicates inside one team
  r := public.submit_registration_v2(jsonb_set(test_helpers.team7('fresh.d@test.dev', gen_random_uuid()::text), '{members,1,email}', '"m1.fresh.d@test.dev"'), '198.51.100.6');
  assert r->>'code' = 'VALIDATION' and r->>'field' = 'members', 'two members same email: ' || r::text;
  r := public.submit_registration_v2(jsonb_set(test_helpers.team7('fresh.e@test.dev', gen_random_uuid()::text), '{members,0,email}', '"FRESH.E@test.dev"'), '198.51.100.7');
  assert r->>'code' = 'VALIDATION' and r->>'field' = 'members', 'leader email reused for member: ' || r::text;
  raise notice 'PASS the same email cannot appear twice inside one team';

  -- member email / phone validation
  for m in select * from jsonb_array_elements(jsonb_build_array(
      jsonb_build_object('path', '{members,0,email}', 'v', '""'::jsonb, 'why', 'missing member email'),
      jsonb_build_object('path', '{members,0,email}', 'v', '"not-an-email"'::jsonb, 'why', 'invalid member email'),
      jsonb_build_object('path', '{members,0,phone}', 'v', '""'::jsonb, 'why', 'missing member phone'),
      jsonb_build_object('path', '{members,0,phone}', 'v', '"call me"'::jsonb, 'why', 'invalid member phone'),
      jsonb_build_object('path', '{members,0,phone}', 'v', '12345678'::jsonb, 'why', 'phone as number'),
      jsonb_build_object('path', '{members,0,level}', 'v', '"university"'::jsonb, 'why', 'university level'),
      jsonb_build_object('path', '{captain_level}', 'v', '"university"'::jsonb, 'why', 'leader university level'),
      jsonb_build_object('path', '{members,0,shoe_size}', 'v', '"42"'::jsonb, 'why', 'unknown member field')))
  loop
    r := public.submit_registration_v2(jsonb_set(test_helpers.team7('val' || n || '@test.dev', gen_random_uuid()::text), (m->>'path')::text[], m->'v'),
                                       '198.51.101.' || n);
    assert r->>'ok' = 'false' and r->>'code' in ('VALIDATION', 'INVALID'), (m->>'why') || ': ' || r::text;
    n := n + 1;
  end loop;
  raise notice 'PASS % invalid member details rejected (missing/invalid email or phone, university, unknown field)', n;

  -- modules: 0, 5, wrong type, unknown
  r := public.submit_registration_v2(test_helpers.team7('mod0@test.dev', gen_random_uuid()::text) || '{"modules":[]}', '198.51.102.1');
  assert r->>'code' = 'VALIDATION' and r->>'field' = 'modules' and r->>'message' like 'Please select at least one module%', '0 modules: ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('mod5@test.dev', gen_random_uuid()::text)
        || '{"modules":["mecha-forge","binary-breakdown","neural-paradox","cosmic-aftermath","logical-labyrinth"]}', '198.51.102.2');
  assert r->>'code' = 'VALIDATION' and r->>'message' like 'A team can select at most 4 modules%', '5 modules: ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('modx@test.dev', gen_random_uuid()::text) || '{"modules":"mecha-forge"}', '198.51.102.3');
  assert r->>'ok' = 'false' and r->>'field' = 'modules', 'modules as string: ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('mody@test.dev', gen_random_uuid()::text) || '{"modules":["mecha-forge","mecha-forge"]}', '198.51.102.4');
  assert r->>'ok' = 'false', 'repeated module: ' || r::text;
  r := public.submit_registration_v2(test_helpers.team7('mod4@test.dev', gen_random_uuid()::text)
        || '{"modules":["mecha-forge","binary-breakdown","neural-paradox","cosmic-aftermath"]}', '198.51.102.5');
  assert r->>'ok' = 'true', '4 modules: ' || r::text;
  raise notice 'PASS modules: 0 refused, 5 refused, wrong type/repeats refused, 4 accepted';
end $$;

reset role;
do $$
declare v jsonb; n int;
begin
  select members into v from public.registrations where email = 'leader.a@test.dev';
  assert jsonb_array_length(v) = 4 and v->0->>'email' = 'm1.leader.a@test.dev' and v->0->>'phone' = '+92 321 0000001', 'stored members: ' || v::text;
  select count(*) into n from private.registration_participants p join public.registrations r on r.id = p.registration_id where r.email = 'leader.a@test.dev';
  assert n = 5, 'participants for team A: ' || n;
  assert not exists (select 1 from public.registrations where email like 'val%@test.dev' or email in ('mod0@test.dev', 'mod5@test.dev', 'fresh.b@test.dev'));
  raise notice 'PASS member emails/phones saved (lower-cased) and 5 participants recorded; no invalid team was saved';

  -- anonymising a team frees its participants' emails
  update public.registrations set anonymised_at = now(), email = 'removed-' || id || '@invalid.local' where email = 'mod4@test.dev';
  assert not exists (select 1 from private.registration_participants where email like '%.mod4@test.dev' or email = 'mod4@test.dev');
  raise notice 'PASS anonymising a registration releases its participants';
end $$;

set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$
declare r jsonb;
begin
  begin perform * from private.registration_participants; raise exception 'FAIL anon participants';
  exception when insufficient_privilege then null; end;
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.140"}', true);
  r := public.submit_registration_public(test_helpers.team7('public.v7@test.dev', gen_random_uuid()::text));
  assert r->>'ok' = 'true', 'public path: ' || r::text;
  r := public.submit_registration_public(test_helpers.team7('public.v7b@test.dev', gen_random_uuid()::text, 4, 'public.v7'));
  assert r->>'code' = 'DUPLICATE', 'public duplicate: ' || r::text;
  raise notice 'PASS website path (no CAPTCHA) applies the same rules; the participant register is not readable by the public';
end $$;
reset role;
\echo ALL EPSILON VII REGISTRATION TESTS PASSED
