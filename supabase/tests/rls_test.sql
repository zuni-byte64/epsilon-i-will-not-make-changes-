-- Security tests. Every block must print PASS; any failure raises an error.
\set ON_ERROR_STOP 1
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@test.dev'),
  ('00000000-0000-0000-0000-00000000000b', 'student@test.dev');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-00000000000a');

create or replace function pg_temp.payload(email text, token text, extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('full_name','Test Person','email',email,'phone','+92 300 1234567','institution','Test College',
    'modules', jsonb_build_array('mecha-forge','binary-breakdown'),'consent',true,'extra',extra,
    'client_token',token,'elapsed_ms',9000,'website','')
$$;
grant execute on function pg_temp.payload(text,text,jsonb) to anon, authenticated;

-- ============ ANON ============
set role anon;
set request.jwt.claims = '{"role":"anon"}';
set request.headers = '{"x-forwarded-for":"203.0.113.7, 10.0.0.1","user-agent":"test"}';

do $$ declare r jsonb; begin
  r := public.submit_registration(pg_temp.payload('One@Test.dev','11111111-1111-1111-1111-111111111111','{"level":"a-level"}'));
  assert r->>'ok' = 'true' and r->>'id' ~ '^EPS27-[A-Z2-9]{6}$', 'valid registration: ' || r::text;
  raise notice 'PASS anon can register -> %', r->>'id';

  r := public.submit_registration(pg_temp.payload('one@test.dev','11111111-1111-1111-1111-111111111111'));
  assert r->>'retry' = 'true', 'idempotent retry: ' || r::text;
  raise notice 'PASS same form token returns same ID (double-submit safe)';

  r := public.submit_registration(pg_temp.payload('ONE@test.dev','22222222-2222-2222-2222-222222222222'));
  assert r->>'code' = 'DUPLICATE', 'duplicate: ' || r::text;
  raise notice 'PASS duplicate email rejected (case-insensitive)';

  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333') || '{"website":"http://spam"}');
  assert r->>'code' = 'SPAM', 'honeypot: ' || r::text;
  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333') || '{"elapsed_ms":500}');
  assert r->>'code' = 'TOO_FAST', 'timing: ' || r::text;
  raise notice 'PASS honeypot and too-fast submissions rejected';

  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333') || '{"modules":["time-travel"]}');
  assert r->>'field' = 'modules', 'bad module: ' || r::text;
  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333') || '{"modules":[]}');
  assert r->>'field' = 'modules', 'empty modules: ' || r::text;
  r := public.submit_registration(pg_temp.payload('not-an-email','33333333-3333-3333-3333-333333333333'));
  assert r->>'field' = 'email', 'bad email: ' || r::text;
  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333') || '{"phone":"<script>"}');
  assert r->>'field' = 'phone', 'bad phone: ' || r::text;
  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333') || '{"consent":false}');
  assert r->>'field' = 'consent', 'consent: ' || r::text;
  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333', jsonb_build_object('notes', repeat('x', 1001))));
  assert r->>'code' = 'VALIDATION', 'extra too long: ' || r::text;
  r := public.submit_registration(pg_temp.payload('a@test.dev','33333333-3333-3333-3333-333333333333', '{"nested":{"a":1}}'));
  assert r->>'code' = 'VALIDATION', 'extra nested: ' || r::text;
  r := public.submit_registration(pg_temp.payload('a@test.dev','not-a-uuid'));
  assert r->>'code' = 'INVALID', 'token: ' || r::text;
  raise notice 'PASS server-side validation (modules, email, phone, consent, extra, token)';

  r := public.submit_ambassador_application(pg_temp.payload('amb@test.dev','44444444-4444-4444-4444-444444444444') || '{"motivation":"too short"}');
  assert r->>'field' = 'motivation', 'motivation: ' || r::text;
  r := public.submit_ambassador_application(pg_temp.payload('amb@test.dev','44444444-4444-4444-4444-444444444444') || jsonb_build_object('motivation', repeat('I love STEM. ', 5)));
  assert r->>'id' ~ '^AMB27-', 'ambassador: ' || r::text;
  raise notice 'PASS ambassador application -> %', r->>'id';
end $$;

-- anon must not read, insert, update or delete anything sensitive
do $$ begin
  begin perform * from public.registrations; raise exception 'FAIL anon read registrations';
  exception when insufficient_privilege then raise notice 'PASS anon cannot read registrations'; end;
  begin perform * from public.ambassador_applications; raise exception 'FAIL anon read ambassadors';
  exception when insufficient_privilege then raise notice 'PASS anon cannot read ambassador applications'; end;
  begin insert into public.registrations (registration_code) values ('X'); raise exception 'FAIL anon insert';
  exception when insufficient_privilege then raise notice 'PASS anon cannot insert directly (must use the function)'; end;
  begin insert into public.admins (user_id) values ('00000000-0000-0000-0000-00000000000b'); raise exception 'FAIL anon admin';
  exception when insufficient_privilege then raise notice 'PASS anon cannot create admins'; end;
  begin perform public.admin_stats(); raise exception 'FAIL anon stats';
  exception when insufficient_privilege then raise notice 'PASS anon cannot call admin_stats'; end;
  begin perform * from private.submission_throttle; raise exception 'FAIL anon private';
  exception when insufficient_privilege then raise notice 'PASS anon cannot touch the private schema'; end;
  assert (select count(*) from public.modules) = 7, 'modules readable';
  assert public.is_admin() = false;
  raise notice 'PASS anon can read the 7 public modules; is_admin() = false';
end $$;

-- rate limit: 1 registration already from this IP; 4 more allowed, then blocked
do $$ declare r jsonb; i int; begin
  for i in 1..4 loop
    r := public.submit_registration(pg_temp.payload('rl' || i || '@test.dev', gen_random_uuid()::text));
    assert r->>'ok' = 'true', 'rl ok ' || r::text;
  end loop;
  r := public.submit_registration(pg_temp.payload('rl9@test.dev', gen_random_uuid()::text));
  assert r->>'code' = 'RATE_LIMITED', 'rate limit: ' || r::text;
  raise notice 'PASS 6th registration from the same IP within 10 min is rate-limited';
end $$;
reset role;

-- ============ SIGNED-IN NON-ADMIN ============
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
do $$ declare n int; begin
  select count(*) into n from public.registrations;
  assert n = 0, 'non-admin sees rows';
  update public.registrations set status = 'confirmed';
  get diagnostics n = row_count;
  assert n = 0, 'non-admin updated rows';
  raise notice 'PASS signed-in non-admin sees 0 registrations and cannot update';
  begin insert into public.admins (user_id) values ('00000000-0000-0000-0000-00000000000b'); raise exception 'FAIL self-admin';
  exception when insufficient_privilege then raise notice 'PASS user cannot make themselves admin'; end;
  begin perform public.admin_stats(); raise exception 'FAIL stats';
  exception when insufficient_privilege then raise notice 'PASS non-admin admin_stats() refused'; end;
  assert public.is_admin() = false;
end $$;
reset role;

-- ============ ADMIN ============
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
do $$ declare n int; s jsonb; begin
  assert public.is_admin(), 'admin flag';
  select count(*) into n from public.registrations;
  assert n = 5, 'admin should see 5 registrations, saw ' || n;
  select count(*) into n from public.registrations where modules @> array['mecha-forge'];
  assert n = 5;
  update public.registrations set status = 'confirmed', admin_notes = 'ok' where email = 'one@test.dev';
  get diagnostics n = row_count; assert n = 1;
  assert (select count(*) from public.status_log where new_status = 'confirmed') = 1, 'audit log';
  raise notice 'PASS admin reads all, filters by module, updates status (audit-logged)';
  begin update public.registrations set status = 'hacked'; raise exception 'FAIL status check';
  exception when check_violation then raise notice 'PASS invalid status value rejected'; end;
  begin update public.registrations set email = 'x@y.z'; raise exception 'FAIL email edit';
  exception when insufficient_privilege then raise notice 'PASS admin cannot alter participant data, only status/notes'; end;
  begin delete from public.registrations; raise exception 'FAIL delete';
  exception when insufficient_privilege then raise notice 'PASS deletes are blocked through the API'; end;
  begin insert into public.admins (user_id) values ('00000000-0000-0000-0000-00000000000b'); raise exception 'FAIL admin adds admin';
  exception when insufficient_privilege then raise notice 'PASS even admins cannot add admins via the API'; end;
  s := public.admin_stats();
  assert (s->>'total')::int = 5 and (s->'by_module'->>'binary-breakdown')::int = 5 and (s->'ambassadors'->>'total')::int = 1, 'stats ' || s::text;
  raise notice 'PASS admin_stats -> total %, confirmed %', s->>'total', s->'by_status'->>'confirmed';
end $$;
reset role;
\echo ALL SECURITY TESTS PASSED
