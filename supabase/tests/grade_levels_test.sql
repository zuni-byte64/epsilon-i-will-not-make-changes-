-- Migration 009: Grade 8 / Grade 9 replace "Lower than O-Level" for new registrations.
\set ON_ERROR_STOP on
reset role;
update public.form_windows set closes_at = null, opens_at = null, is_open = true where form = 'registration';
insert into auth.users (id, email, email_confirmed_at) values ('a0000000-0000-4000-8000-000000000009', 'grades@acc.dev', now()) on conflict (id) do nothing;
set role authenticated;
do $$
declare r jsonb;
begin
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.209"}', true);
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000009"}', true);
  r := public.submit_registration_public(jsonb_set(test_helpers.team7('g8.lead@test.dev', gen_random_uuid()::text) || '{"captain_level":"grade-8"}', '{members,0,level}', '"grade-9"'));
  assert (r->>'ok')::boolean, r::text;
  raise notice 'PASS Grade 8 (team leader) and Grade 9 (member) accepted: %', r->>'id';
  r := public.submit_registration_public(jsonb_set(test_helpers.team7('g9.lead@test.dev', gen_random_uuid()::text) || '{"captain_level":"grade-9"}', '{members,1,level}', '"grade-8"'));
  assert (r->>'ok')::boolean, r::text;
  r := public.submit_registration_public(test_helpers.team7('old.lvl@test.dev', gen_random_uuid()::text) || '{"captain_level":"below-o-level"}');
  assert r->>'code' = 'VALIDATION', r::text;
  r := public.submit_registration_public(jsonb_set(test_helpers.team7('old.lvl2@test.dev', gen_random_uuid()::text), '{members,2,level}', '"below-o-level"'));
  assert r->>'code' = 'VALIDATION', r::text;
  r := public.submit_registration_public(test_helpers.team7('g10.lvl@test.dev', gen_random_uuid()::text) || '{"captain_level":"grade-10"}');
  assert r->>'code' = 'VALIDATION', r::text;
  raise notice 'PASS "Lower than O-Level" (leader and member) and unknown grades are refused for new registrations';
  r := public.submit_registration_public(test_helpers.team7('ol.lvl@test.dev', gen_random_uuid()::text) || '{"captain_level":"o-level"}');
  assert (r->>'ok')::boolean, r::text;
  raise notice 'PASS O Level / A Level still accepted';
end $$;
reset role;
do $$
declare tok text; p jsonb; rec jsonb;
begin
  assert (select extra->>'captain_level' from public.registrations where email = 'g8.lead@test.dev') = 'grade-8';
  assert (select members->0->>'level' from public.registrations where email = 'g8.lead@test.dev') = 'grade-9';
  assert (select count(*) from public.registrations where extra->>'captain_level' = 'below-o-level') >= 1;
  raise notice 'PASS stored values: grade-8 / grade-9; earlier "below-o-level" registrations are untouched';
  tok := private.new_sheet_export_token();
  p := public.sheet_export_pending(tok, 200);
  select x into rec from jsonb_array_elements(p) x where x->>'leader_email' = 'g8.lead@test.dev';
  assert rec->>'leader_level' = 'Grade 8' and rec->'members'->0->>'level' = 'Grade 9', rec::text;
  assert private.level_label('below-o-level') = 'Lower than O-Level';
  raise notice 'PASS Google Sheets export shows "Grade 8" / "Grade 9" (and still labels old "Lower than O-Level" rows)';
end $$;
