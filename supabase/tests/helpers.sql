-- Test-only helpers (never part of a migration).
create schema if not exists test_helpers;
create or replace function test_helpers.team(p_email text, p_token text, p_members int default 4)
returns jsonb language sql as $$
  select jsonb_build_object(
    'team_name', 'Strange Attractors',
    'full_name', 'Ayesha Khan', 'captain_level', 'a-level',
    'email', p_email, 'phone', '+92 300 1234567', 'institution', 'Test College',
    'members', (select jsonb_agg(jsonb_build_object('full_name', 'Member ' || g, 'level', 'o-level')) from generate_series(1, p_members) g),
    'modules', jsonb_build_array('mecha-forge', 'binary-breakdown'),
    'agree_rules', true, 'agree_terms', true, 'guardian_consent', true,
    'client_token', p_token, 'elapsed_ms', 9000, 'website', '')
$$;
create or replace function test_helpers.amb(p_email text, p_token text)
returns jsonb language sql as $$
  select jsonb_build_object('full_name', 'Sara Ahmed', 'email', p_email, 'phone', '+92 321 7654321',
    'institution', 'Example High School', 'year', 'a-level',
    'motivation', 'I want to bring more students at my school into STEM competitions.',
    'agree_rules', true, 'agree_terms', true, 'guardian_consent', true,
    'client_token', p_token, 'elapsed_ms', 9000)
$$;
grant usage on schema test_helpers to anon, authenticated, service_role;
grant execute on all functions in schema test_helpers to anon, authenticated, service_role;
