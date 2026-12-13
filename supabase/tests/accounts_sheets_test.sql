-- Migration 008: accounts required, "Lower than O-Level", Google Sheets export.
\set ON_ERROR_STOP on
reset role;
-- Test accounts: confirmed, unconfirmed, anonymous.
insert into auth.users (id, email, email_confirmed_at, is_anonymous) values
  ('a0000000-0000-4000-8000-000000000001', 'confirmed@acc.dev', now(), false),
  ('a0000000-0000-4000-8000-000000000002', 'unconfirmed@acc.dev', null, false),
  ('a0000000-0000-4000-8000-000000000003', null, null, true)
on conflict (id) do nothing;
update public.form_windows set closes_at = null, opens_at = null, is_open = true where form = 'registration';

-- Privileges
do $$
begin
  assert not has_function_privilege('anon', 'public.submit_registration_public(jsonb)', 'execute');
  assert has_function_privilege('authenticated', 'public.submit_registration_public(jsonb)', 'execute');
  assert not has_function_privilege('anon', 'public.submit_registration_v3(jsonb, text, uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'public.submit_registration_v3(jsonb, text, uuid)', 'execute');
  assert has_function_privilege('service_role', 'public.submit_registration_v3(jsonb, text, uuid)', 'execute');
  assert not has_function_privilege('service_role', 'public.submit_registration_v2(jsonb, text)', 'execute');
  assert not has_function_privilege('anon', 'private.new_sheet_export_token()', 'execute');
  assert not has_function_privilege('authenticated', 'private.new_sheet_export_token()', 'execute');
  assert not has_table_privilege('anon', 'private.sheet_export_tokens', 'select');
  assert not has_table_privilege('authenticated', 'private.sheet_exported', 'select');
  assert has_function_privilege('anon', 'public.submit_ambassador_public(jsonb)', 'execute');
  raise notice 'PASS anon key can no longer submit registrations; only signed-in accounts can (ambassador form unchanged)';
  raise notice 'PASS Edge Function must use v3 (verified account); token functions and tables are private';
end $$;

-- 1. Anonymous visitor (public key, no account)
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$
begin
  begin
    perform public.submit_registration_public(test_helpers.team7('anon.acc@test.dev', gen_random_uuid()::text));
    raise exception 'FAIL anon could submit';
  exception when insufficient_privilege then
    raise notice 'PASS a visitor without an account is refused by the database (permission denied)';
  end;
  begin
    perform 1 from public.registrations limit 1;
    raise exception 'FAIL anon read registrations';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 2. Signed-in accounts
set role authenticated;
do $$
declare r jsonb;
begin
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.201"}', true);

  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000002"}', true);
  r := public.submit_registration_public(test_helpers.team7('unconf.acc@test.dev', gen_random_uuid()::text));
  assert r->>'code' = 'EMAIL_NOT_CONFIRMED', r::text;
  raise notice 'PASS unconfirmed email address is refused: %', r->>'message';

  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000003"}', true);
  r := public.submit_registration_public(test_helpers.team7('anonymous.acc@test.dev', gen_random_uuid()::text));
  assert r->>'code' = 'AUTH_REQUIRED', r::text;
  raise notice 'PASS anonymous sign-in is refused';

  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-4000-8000-0000000000ff"}', true);
  r := public.submit_registration_public(test_helpers.team7('ghost.acc@test.dev', gen_random_uuid()::text));
  assert r->>'code' = 'AUTH_REQUIRED', r::text;
  raise notice 'PASS a token for a deleted/unknown account is refused';

  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000001"}', true);
  r := public.submit_registration_public(
    jsonb_set(test_helpers.team7('lower.acc@test.dev', '80000000-0000-4000-8000-000000000001') || '{"captain_level":"below-o-level"}',
              '{members,0,level}', '"below-o-level"'));
  assert (r->>'ok')::boolean, r::text;
  raise notice 'PASS confirmed account registers a team with "Lower than O-Level" (leader + member): %', r->>'id';
  r := public.submit_registration_public(
    jsonb_set(test_helpers.team7('lower.acc@test.dev', '80000000-0000-4000-8000-000000000001') || '{"captain_level":"below-o-level"}',
              '{members,0,level}', '"below-o-level"'));
  assert (r->>'retry')::boolean, r::text;
  raise notice 'PASS retry of the same submission returns the same ID (no duplicate)';

  r := public.submit_registration_public(test_helpers.team7('badlvl.acc@test.dev', gen_random_uuid()::text) || '{"captain_level":"phd"}');
  assert r->>'code' = 'VALIDATION', r::text;
  r := public.submit_registration_public(jsonb_set(test_helpers.team7('badlvl2.acc@test.dev', gen_random_uuid()::text), '{members,1,level}', '"university"'));
  assert r->>'code' = 'VALIDATION', r::text;
  raise notice 'PASS levels outside the list are still refused (leader and member)';

  r := public.submit_registration_public(test_helpers.team7('m1.lower.acc@test.dev', gen_random_uuid()::text, 4, 'zz'));
  assert r->>'code' = 'DUPLICATE', r::text;
  raise notice 'PASS one-registration-per-participant rule still applies';

  begin
    perform 1 from public.registrations limit 1;
    -- RLS: an ordinary account sees nothing at all
    assert (select count(*) from public.registrations) = 0;
    raise notice 'PASS an ordinary signed-in account cannot see any registration (RLS, admin + MFA only)';
  exception when insufficient_privilege then
    raise notice 'PASS an ordinary signed-in account cannot read registrations';
  end;
  begin
    perform public.admin_sheet_sync_status();
    raise exception 'FAIL non-admin read sync status';
  exception when insufficient_privilege then
    raise notice 'PASS sheet sync status is admin-only';
  end;
end $$;
reset role;

do $$
begin
  assert (select extra->>'captain_level' from public.registrations where email = 'lower.acc@test.dev') = 'below-o-level';
  assert (select members->0->>'level' from public.registrations where email = 'lower.acc@test.dev') = 'below-o-level';
  assert (select user_id from public.registrations where email = 'lower.acc@test.dev') = 'a0000000-0000-4000-8000-000000000001';
  assert not exists (select 1 from public.registrations where email in ('unconf.acc@test.dev', 'anonymous.acc@test.dev', 'ghost.acc@test.dev', 'anon.acc@test.dev'));
  raise notice 'PASS stored: "below-o-level" for leader and member, and the submitting account (user_id)';
end $$;

-- 3. Edge Function path (service role) must pass a verified account
set role service_role;
set request.jwt.claims = '{"role":"service_role"}';
do $$
declare r jsonb;
begin
  r := public.submit_registration_v3(test_helpers.team7('edge.acc@test.dev', gen_random_uuid()::text), '198.51.100.201', null);
  assert r->>'code' = 'AUTH_REQUIRED', r::text;
  r := public.submit_registration_v3(test_helpers.team7('edge.acc@test.dev', gen_random_uuid()::text), '198.51.100.201', 'a0000000-0000-4000-8000-000000000001');
  assert (r->>'ok')::boolean, r::text;
  begin
    perform public.submit_registration_v2(test_helpers.team7('edge2.acc@test.dev', gen_random_uuid()::text), '198.51.100.202');
    raise exception 'FAIL service role could still call v2';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS Edge Function path: no account -> refused; verified account -> saved; v2 no longer callable';
end $$;
reset role;

-- 4. Google Sheets export
do $$
declare
  tok text; old text; p jsonb; n int; first jsonb;
begin
  old := private.new_sheet_export_token();
  tok := private.new_sheet_export_token();
  assert char_length(tok) = 64 and tok ~ '^[0-9a-f]+$';
  assert (select count(*) from private.sheet_export_tokens) = 1;
  assert not exists (select 1 from private.sheet_export_tokens where token_hash = tok);
  raise notice 'PASS export token: 64 hex chars, stored only as a hash, new token replaces the old one';
  perform set_config('test.tok', tok, false);
  perform set_config('test.old', old, false);
end $$;

set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$
declare
  tok text := current_setting('test.tok'); p jsonb; n int; rec jsonb; again jsonb;
begin
  begin perform public.sheet_export_pending(current_setting('test.old')); raise exception 'FAIL old token';
  exception when insufficient_privilege then null; end;
  begin perform public.sheet_export_pending(repeat('0', 64)); raise exception 'FAIL wrong token';
  exception when insufficient_privilege then null; end;
  begin perform public.sheet_export_pending(null); raise exception 'FAIL null token';
  exception when insufficient_privilege then null; end;
  begin perform public.sheet_export_ack('nope', array['x']); raise exception 'FAIL ack wrong token';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS missing, wrong or replaced tokens are refused';

  p := public.sheet_export_pending(tok, 200);
  assert jsonb_array_length(p) >= 2, p::text;
  select x into rec from jsonb_array_elements(p) x where x->>'leader_email' = 'lower.acc@test.dev';
  assert rec->>'leader_level' = 'Lower than O-Level', rec::text;
  assert rec->'members'->0->>'level' = 'Lower than O-Level', rec::text;
  assert rec->'members'->0->>'email' is not null and rec->'members'->0->>'phone' is not null;
  assert rec->>'account_email' = 'confirmed@acc.dev', rec::text;
  assert rec->'modules'->>0 is not null;
  assert not (rec ? 'fee_total') and not (rec ? 'total');
  raise notice 'PASS export rec has every detail incl. "Lower than O-Level", member emails/phones, modules, account — and no total cost';

  n := public.sheet_export_ack(tok, array[rec->>'registration_id', rec->>'registration_id', 'EPS27-NOPE']);
  assert n = 1, n::text;
  n := public.sheet_export_ack(tok, array[rec->>'registration_id']);
  assert n = 0;
  again := public.sheet_export_pending(tok, 200);
  assert not exists (select 1 from jsonb_array_elements(again) x where x->>'registration_id' = rec->>'registration_id');
  assert jsonb_array_length(again) = jsonb_array_length(p) - 1;
  raise notice 'PASS acknowledged rows are never exported twice; repeated/unknown IDs are ignored';
  begin perform public.sheet_export_ack(tok, array(select 'x' || g from generate_series(1, 501) g)); raise exception 'FAIL big ack';
  exception when invalid_parameter_value then null; end;
  assert jsonb_array_length(public.sheet_export_pending(tok, 1)) = 1;
  raise notice 'PASS batch size limits work';
end $$;
reset role;

do $$
declare tok text := current_setting('test.tok'); before int; code text;
begin
  select registration_code into code from public.registrations where email = 'edge.acc@test.dev';
  before := jsonb_array_length(public.sheet_export_pending(tok, 200));
  update public.registrations set anonymised_at = now() where registration_code = code;
  assert jsonb_array_length(public.sheet_export_pending(tok, 200)) = before - 1;
  raise notice 'PASS anonymised registrations are not exported';
end $$;
