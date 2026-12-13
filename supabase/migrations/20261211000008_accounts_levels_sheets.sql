-- =====================================================================
-- 008  Accounts, "Lower than O-Level", Google Sheets export
-- ---------------------------------------------------------------------
--  1. New study level "Lower than O-Level" for the team leader and members.
--  2. Team registration now REQUIRES a signed-in account (Supabase Auth,
--     email + password or Google) with a confirmed email address.
--     - The public (anon) key can no longer submit registrations.
--     - Each new registration records which account submitted it (user_id).
--     - Ordinary accounts still cannot read ANY registration: the existing
--       admin-only + MFA policies are untouched.
--  3. Google Sheets export: a Google Apps Script copies new registrations
--     into a Google Sheet. It authenticates with a secret export token that
--     is stored here only as a SHA-256 hash. Create the token by running
--         select private.new_sheet_export_token();
--     in the SQL Editor (running it again replaces the old token).
--
-- Additive: no existing registration is changed or deleted, and no
-- existing RLS policy is relaxed. Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Form rules (same JSON as src/config/form-rules.json; npm test checks it)
-- ---------------------------------------------------------------------
with doc as (select $form_rules$
{
  "version": "2026-12-11-v3",
  "registration": {
    "fields": [
      { "name": "team_name", "label": "Team name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 60, "span": "full" },
      { "name": "full_name", "label": "Team leader's full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "captain_level", "label": "Team leader's study level", "type": "select", "required": true, "span": "half", "placeholder": "Study Level",
        "options": [
          { "value": "below-o-level", "label": "Lower than O-Level" },
          { "value": "o-level", "label": "O Level / Matric" },
          { "value": "a-level", "label": "A Level / Intermediate" }
        ] },
      { "name": "email", "label": "Team leader's email address", "type": "email", "required": true, "column": true, "maxLength": 254, "autoComplete": "email", "span": "half", "help": "Each email address can be registered only once — as a team leader or as a member." },
      { "name": "phone", "label": "Team leader's phone number", "type": "tel", "required": true, "column": true, "minLength": 7, "maxLength": 20, "placeholder": "+92 300 1234567", "autoComplete": "tel", "span": "half" },
      { "name": "institution", "label": "School / college", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 160, "autoComplete": "organization", "span": "full" },
      { "name": "members", "label": "Other team members", "type": "members", "required": true, "column": true, "minItems": 4, "maxItems": 6, "span": "full",
        "help": "Teams have 5 to 7 people in total: the team leader plus 4 to 6 members. Individual entries are not accepted. Every member needs their own email address and contact number.",
        "itemFields": [
          { "name": "full_name", "label": "Full name", "type": "text", "required": true, "minLength": 2, "maxLength": 120 },
          { "name": "level", "label": "Study Level", "type": "select", "required": true, "placeholder": "Study Level",
            "options": [
              { "value": "below-o-level", "label": "Lower than O-Level" },
              { "value": "o-level", "label": "O Level / Matric" },
              { "value": "a-level", "label": "A Level / Intermediate" }
            ] },
          { "name": "email", "label": "Email address", "type": "email", "required": true, "maxLength": 254, "placeholder": "Email address" },
          { "name": "phone", "label": "Contact number", "type": "tel", "required": true, "minLength": 7, "maxLength": 20, "placeholder": "Contact number" }
        ] },
      { "name": "modules", "label": "Modules", "type": "modules", "required": true, "column": true, "minItems": 1, "maxItems": 4, "span": "full", "help": "Select at least 1 and at most 4 modules." },
      { "name": "notes", "label": "Accessibility needs or anything we should know", "type": "textarea", "required": false, "maxLength": 500, "span": "full" },
      { "name": "agree_rules", "label": "I have read and agree to the", "linkText": "competition rules", "linkHref": "/rules", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "agree_terms", "label": "I have read the", "linkText": "privacy notice", "linkHref": "/privacy", "labelAfter": "and agree to Epsilon storing these details to run the event.", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "guardian_consent", "label": "If any team member is under 18, I confirm their parent or guardian has agreed to their participation and to their details being shared with Epsilon.", "type": "consent", "required": true, "column": true, "span": "full" }
    ]
  },
  "ambassador": {
    "fields": [
      { "name": "full_name", "label": "Full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "email", "label": "Email address", "type": "email", "required": true, "column": true, "maxLength": 254, "autoComplete": "email", "span": "half" },
      { "name": "phone", "label": "Phone number", "type": "tel", "required": true, "column": true, "minLength": 7, "maxLength": 20, "autoComplete": "tel", "span": "half" },
      { "name": "institution", "label": "Institution you would represent", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 160, "autoComplete": "organization", "span": "half" },
      { "name": "year", "label": "Study Level", "type": "select", "required": false, "span": "half", "placeholder": "Study Level",
        "options": [
          { "value": "o-level", "label": "O Level / Matric" },
          { "value": "a-level", "label": "A Level / Intermediate" }
        ] },
      { "name": "social", "label": "Social profile", "type": "text", "required": false, "maxLength": 200, "placeholder": "@handle or link", "span": "half" },
      { "name": "motivation", "label": "Why do you want to be an Epsilon ambassador?", "type": "textarea", "required": true, "column": true, "minLength": 30, "maxLength": 1200, "span": "full" },
      { "name": "agree_rules", "label": "I agree to follow the Epsilon", "linkText": "rules and code of conduct", "linkHref": "/rules", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "agree_terms", "label": "I have read the", "linkText": "privacy notice", "linkHref": "/privacy", "labelAfter": "and agree to Epsilon storing these details.", "type": "consent", "required": true, "column": true, "span": "full" },
      { "name": "guardian_consent", "label": "If I am under 18, my parent or guardian has agreed to this application.", "type": "consent", "required": true, "column": true, "span": "full" }
    ]
  }
}
$form_rules$::jsonb as j)
insert into private.form_rules (form, version, rules)
select f.key, doc.j->>'version', f.value
from doc, jsonb_each(doc.j - 'version') f
on conflict (form) do update set version = excluded.version, rules = excluded.rules, updated_at = now();

-- ---------------------------------------------------------------------
-- 2. Which account submitted each registration (older rows stay empty)
-- ---------------------------------------------------------------------
alter table public.registrations
  add column if not exists user_id uuid references auth.users (id) on delete set null;
create index if not exists registrations_user_idx on public.registrations (user_id);

-- An account may register a team only if it exists, its email address is
-- confirmed and it is not an anonymous sign-in. Read through to_jsonb so the
-- check keeps working if Supabase adds or renames optional auth columns.
create or replace function private.account_problem(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u jsonb;
begin
  if p_user_id is null then
    return private.form_error('AUTH_REQUIRED', 'Please sign in or create an account before registering your team.');
  end if;
  select to_jsonb(x) into u from auth.users x where x.id = p_user_id;
  if u is null then
    return private.form_error('AUTH_REQUIRED', 'Your account could not be found. Please sign in again.');
  end if;
  if coalesce((u->>'is_anonymous')::boolean, false) then
    return private.form_error('AUTH_REQUIRED', 'Please sign in with your email address or Google account before registering.');
  end if;
  if u->>'email_confirmed_at' is null and u->>'confirmed_at' is null then
    return private.form_error('EMAIL_NOT_CONFIRMED', 'Please confirm your email address first: open the link we emailed you, then sign in again.');
  end if;
  return null;
end $$;

-- Registration for a verified account. Called by submit_registration_public
-- (browser, signed in) and by the `submit` Edge Function (CAPTCHA mode).
create or replace function public.submit_registration_v3(payload jsonb, p_client_ip text, p_user_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_err jsonb;
  r     jsonb;
begin
  v_err := private.account_problem(p_user_id);
  if v_err is not null then return v_err; end if;
  r := public.submit_registration_v2(payload, p_client_ip);
  if coalesce((r->>'ok')::boolean, false) then
    update public.registrations set user_id = p_user_id
    where registration_code = r->>'id' and user_id is null;
  end if;
  return r;
end $$;

-- The browser path: only a signed-in (authenticated) session may call it.
create or replace function public.submit_registration_public(payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt()->>'role', '') <> 'authenticated' then
    return private.form_error('AUTH_REQUIRED', 'Please sign in or create an account before registering your team.');
  end if;
  return public.submit_registration_v3(payload, private.request_ip(), auth.uid());
end $$;

-- ---------------------------------------------------------------------
-- 3. Google Sheets export (pull model, token-protected)
-- ---------------------------------------------------------------------
create table if not exists private.sheet_export_tokens (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table private.sheet_export_tokens enable row level security;

create table if not exists private.sheet_exported (
  registration_id uuid primary key references public.registrations (id) on delete cascade,
  exported_at     timestamptz not null default now()
);
alter table private.sheet_exported enable row level security;

-- Run in the SQL Editor. Returns the token ONCE; only its hash is stored.
create or replace function private.new_sheet_export_token()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  t text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  delete from private.sheet_export_tokens where true;
  insert into private.sheet_export_tokens (token_hash) values (encode(sha256(convert_to(t, 'UTF8')), 'hex'));
  return t;
end $$;

create or replace function private.sheet_token_ok(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_token is not null and char_length(p_token) = 64 and exists (
    select 1 from private.sheet_export_tokens
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex'));
$$;

create or replace function private.level_label(p_value text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((
    select o->>'label'
    from private.form_rules fr,
         jsonb_array_elements(fr.rules->'fields') f,
         jsonb_array_elements(f->'options') o
    where fr.form = 'registration' and f->>'name' = 'captain_level' and o->>'value' = p_value
    limit 1), p_value);
$$;

-- Registrations not yet copied to the sheet (oldest first). No fee totals.
create or replace function public.sheet_export_pending(p_token text, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sheet_token_ok(p_token) then
    raise exception 'invalid export token' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(q.item order by q.created_at, q.id)
    from (
      select jsonb_build_object(
        'registration_id', r.registration_code,
        'submitted_at',    to_char(r.created_at at time zone 'Asia/Karachi', 'YYYY-MM-DD HH24:MI:SS'),
        'status',          r.status,
        'team_name',       r.team_name,
        'team_size',       r.team_size,
        'leader_name',     r.full_name,
        'leader_level',    private.level_label(r.extra->>'captain_level'),
        'leader_email',    r.email,
        'leader_phone',    r.phone,
        'institution',     r.institution,
        'members', coalesce((
          select jsonb_agg(jsonb_build_object(
                   'name', m->>'full_name', 'level', private.level_label(m->>'level'),
                   'email', m->>'email', 'phone', m->>'phone') order by o)
          from jsonb_array_elements(r.members) with ordinality as t(m, o)), '[]'::jsonb),
        'modules', coalesce((
          select jsonb_agg(coalesce(md.name, s) order by o)
          from unnest(r.modules) with ordinality as u(s, o)
          left join public.modules md on md.slug = u.s), '[]'::jsonb),
        'notes',           coalesce(r.extra->>'notes', ''),
        'account_email',   coalesce((select a.email from auth.users a where a.id = r.user_id), '')
      ) as item, r.created_at, r.id
      from public.registrations r
      where r.anonymised_at is null
        and not exists (select 1 from private.sheet_exported e where e.registration_id = r.id)
      order by r.created_at, r.id
      limit least(greatest(coalesce(p_limit, 100), 1), 200)
    ) q), '[]'::jsonb);
end $$;

-- The script calls this AFTER the rows are in the sheet. Returns how many
-- registrations were newly marked; unknown or repeated IDs are ignored.
create or replace function public.sheet_export_ack(p_token text, p_ids text[])
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  if not private.sheet_token_ok(p_token) then
    raise exception 'invalid export token' using errcode = '42501';
  end if;
  if coalesce(array_length(p_ids, 1), 0) > 500 then
    raise exception 'too many ids' using errcode = '22023';
  end if;
  insert into private.sheet_exported (registration_id)
  select r.id from public.registrations r where r.registration_code = any (p_ids)
  on conflict (registration_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Admin dashboard: how many registrations are waiting for the sheet.
create or replace function public.admin_sheet_sync_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'token_set', exists (select 1 from private.sheet_export_tokens),
    'waiting',   (select count(*) from public.registrations r where r.anonymised_at is null
                    and not exists (select 1 from private.sheet_exported e where e.registration_id = r.id)),
    'exported',  (select count(*) from private.sheet_exported),
    'last_exported_at', (select max(exported_at) from private.sheet_exported));
end $$;

-- ---------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------
revoke all on function private.account_problem(uuid) from public;
revoke all on function private.new_sheet_export_token() from public;
revoke all on function private.sheet_token_ok(text) from public;
revoke all on function private.level_label(text) from public;
revoke all on function public.submit_registration_v3(jsonb, text, uuid) from public;
revoke all on function public.submit_registration_public(jsonb) from public;
revoke all on function public.sheet_export_pending(text, integer) from public;
revoke all on function public.sheet_export_ack(text, text[]) from public;
revoke all on function public.admin_sheet_sync_status() from public;
revoke all on table private.sheet_export_tokens, private.sheet_exported from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table private.sheet_export_tokens, private.sheet_exported from anon, authenticated';
    execute 'revoke all on function public.submit_registration_v3(jsonb, text, uuid) from anon, authenticated';
    -- Registration needs an account: the anon (public) key may no longer submit.
    execute 'revoke all on function public.submit_registration_public(jsonb) from anon';
    execute 'grant execute on function public.submit_registration_public(jsonb) to authenticated';
    -- The Apps Script calls these with the public key + the secret export token.
    execute 'grant execute on function public.sheet_export_pending(text, integer) to anon, authenticated';
    execute 'grant execute on function public.sheet_export_ack(text, text[]) to anon, authenticated';
    execute 'grant execute on function public.admin_sheet_sync_status() to authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    -- The Edge Function must now pass a verified account: v2 is no longer callable directly.
    execute 'revoke all on function public.submit_registration_v2(jsonb, text) from service_role';
    execute 'grant execute on function public.submit_registration_v3(jsonb, text, uuid) to service_role';
  end if;
end $$;
