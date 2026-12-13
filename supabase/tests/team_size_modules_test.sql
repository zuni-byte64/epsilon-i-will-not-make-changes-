-- Migration 011: teams of 4-7 (leader + 3..6 members); 1 to all 7 modules.
\set ON_ERROR_STOP on
reset role;
update public.form_windows set closes_at = null, opens_at = null, is_open = true where form = 'registration';
insert into auth.users (id, email, email_confirmed_at) values ('a0000000-0000-4000-8000-000000000011', 'size@acc.dev', now()) on conflict (id) do nothing;
set role authenticated;
do $$
declare r jsonb; all7 jsonb;
begin
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.211"}', true);
  perform set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-4000-8000-000000000011"}', true);
  r := public.submit_registration_public(test_helpers.team7('four.lead@test.dev', gen_random_uuid()::text, 3));
  assert (r->>'ok')::boolean, r::text;
  raise notice 'PASS team of 4 (team leader + 3 members) accepted: %', r->>'id';
  r := public.submit_registration_public(test_helpers.team7('three.lead@test.dev', gen_random_uuid()::text, 2));
  assert r->>'code' = 'VALIDATION', r::text;
  r := public.submit_registration_public(test_helpers.team7('eight.lead@test.dev', gen_random_uuid()::text, 7));
  assert r->>'code' = 'VALIDATION', r::text;
  raise notice 'PASS team of 3 and team of 8 refused';
  select jsonb_agg(slug order by slug) into all7 from public.modules where active;
  assert jsonb_array_length(all7) = 7, all7::text;
  r := public.submit_registration_public(jsonb_set(test_helpers.team7('seven.mods@test.dev', gen_random_uuid()::text, 6), '{modules}', all7));
  assert (r->>'ok')::boolean, r::text;
  raise notice 'PASS team of 7 with all 7 modules accepted: %', r->>'id';
  r := public.submit_registration_public(jsonb_set(test_helpers.team7('zero.mods@test.dev', gen_random_uuid()::text, 4), '{modules}', '[]'));
  assert r->>'code' = 'VALIDATION', r::text;
  raise notice 'PASS zero modules refused';
end $$;
reset role;
do $$
begin
  assert (select team_size from public.registrations where email = 'four.lead@test.dev') = 4;
  assert (select cardinality(modules) from public.registrations where email = 'seven.mods@test.dev') = 7;
  raise notice 'PASS stored: team_size 4; 7 modules';
end $$;
