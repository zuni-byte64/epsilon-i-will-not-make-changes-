-- =====================================================================
-- Epsilon 2026 — 004: security hardening, team registration, deadlines
--
-- Additive migration. It does NOT modify 001–003, does NOT delete any
-- registration rows and does NOT relax any existing RLS policy.
--   1. Open/close windows (deadline) enforced in the database
--   2. Strict server-side validation driven by private.form_rules
--      (the same JSON as src/config/form-rules.json)
--   3. Submissions only via the `submit` Edge Function (CAPTCHA verified);
--      the public can no longer call the submission functions directly
--   4. Atomic rate limiting that counts every attempt, including invalid ones
--   5. Idempotency bound to a hash of the submitted data
--   6. Admin access requires MFA (aal2) at the database level
--  15. Consent records + data-retention (anonymisation) controls
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Server-side secret used to hash IP addresses (never leaves the DB)
-- ---------------------------------------------------------------------
create table if not exists private.secrets (
  id      boolean primary key default true check (id),
  ip_salt text not null default encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex')
);
insert into private.secrets default values on conflict (id) do nothing;
alter table private.secrets enable row level security;

-- ---------------------------------------------------------------------
-- 2. Form rules (copied verbatim from src/config/form-rules.json;
--    `npm test` checks the two are identical)
-- ---------------------------------------------------------------------
create table if not exists private.form_rules (
  form       text primary key check (form in ('registration', 'ambassador')),
  version    text not null,
  rules      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table private.form_rules enable row level security;

with doc as (select $form_rules$
{
  "version": "2026-12-09",
  "registration": {
    "fields": [
      {
        "name": "team_name",
        "label": "Team name",
        "type": "text",
        "required": true,
        "column": true,
        "minLength": 2,
        "maxLength": 60,
        "span": "full"
      },
      {
        "name": "full_name",
        "label": "Team captain's full name",
        "type": "text",
        "required": true,
        "column": true,
        "minLength": 2,
        "maxLength": 120,
        "autoComplete": "name",
        "span": "half"
      },
      {
        "name": "captain_level",
        "label": "Captain's level of study",
        "type": "select",
        "required": true,
        "span": "half",
        "options": [
          {
            "value": "o-level",
            "label": "O Level / Matric"
          },
          {
            "value": "a-level",
            "label": "A Level / Intermediate"
          },
          {
            "value": "undergraduate",
            "label": "Undergraduate"
          },
          {
            "value": "other",
            "label": "Other"
          }
        ]
      },
      {
        "name": "email",
        "label": "Captain's email address",
        "type": "email",
        "required": true,
        "column": true,
        "maxLength": 254,
        "autoComplete": "email",
        "span": "half",
        "help": "One registration per captain email address."
      },
      {
        "name": "phone",
        "label": "Captain's phone number",
        "type": "tel",
        "required": true,
        "column": true,
        "minLength": 7,
        "maxLength": 20,
        "placeholder": "+92 300 1234567",
        "autoComplete": "tel",
        "span": "half"
      },
      {
        "name": "institution",
        "label": "School / college / university",
        "type": "text",
        "required": true,
        "column": true,
        "minLength": 2,
        "maxLength": 160,
        "autoComplete": "organization",
        "span": "full"
      },
      {
        "name": "members",
        "label": "Other team members",
        "type": "members",
        "required": true,
        "column": true,
        "minItems": 4,
        "maxItems": 6,
        "span": "full",
        "help": "Teams have 5 to 7 people in total: the captain plus 4 to 6 members. Individual entries are not accepted.",
        "itemFields": [
          {
            "name": "full_name",
            "label": "Full name",
            "type": "text",
            "required": true,
            "minLength": 2,
            "maxLength": 120
          },
          {
            "name": "level",
            "label": "Level of study",
            "type": "select",
            "required": true,
            "options": [
              {
                "value": "o-level",
                "label": "O Level / Matric"
              },
              {
                "value": "a-level",
                "label": "A Level / Intermediate"
              },
              {
                "value": "undergraduate",
                "label": "Undergraduate"
              },
              {
                "value": "other",
                "label": "Other"
              }
            ]
          }
        ]
      },
      {
        "name": "modules",
        "label": "Modules",
        "type": "modules",
        "required": true,
        "column": true,
        "minItems": 1,
        "maxItems": 4,
        "span": "full",
        "help": "Choose 1 to 4 modules for your team."
      },
      {
        "name": "notes",
        "label": "Accessibility needs or anything we should know",
        "type": "textarea",
        "required": false,
        "maxLength": 500,
        "span": "full"
      },
      {
        "name": "agree_rules",
        "label": "I have read and agree to the",
        "linkText": "competition rules",
        "linkHref": "/rules",
        "type": "consent",
        "required": true,
        "column": true,
        "span": "full"
      },
      {
        "name": "agree_terms",
        "label": "I have read the",
        "linkText": "privacy notice",
        "linkHref": "/privacy",
        "labelAfter": "and agree to Epsilon storing these details to run the event.",
        "type": "consent",
        "required": true,
        "column": true,
        "span": "full"
      },
      {
        "name": "guardian_consent",
        "label": "If any team member is under 18, I confirm their parent or guardian has agreed to their participation and to their details being shared with Epsilon.",
        "type": "consent",
        "required": true,
        "column": true,
        "span": "full"
      }
    ]
  },
  "ambassador": {
    "fields": [
      {
        "name": "full_name",
        "label": "Full name",
        "type": "text",
        "required": true,
        "column": true,
        "minLength": 2,
        "maxLength": 120,
        "autoComplete": "name",
        "span": "half"
      },
      {
        "name": "email",
        "label": "Email address",
        "type": "email",
        "required": true,
        "column": true,
        "maxLength": 254,
        "autoComplete": "email",
        "span": "half"
      },
      {
        "name": "phone",
        "label": "Phone number",
        "type": "tel",
        "required": true,
        "column": true,
        "minLength": 7,
        "maxLength": 20,
        "autoComplete": "tel",
        "span": "half"
      },
      {
        "name": "institution",
        "label": "Institution you would represent",
        "type": "text",
        "required": true,
        "column": true,
        "minLength": 2,
        "maxLength": 160,
        "autoComplete": "organization",
        "span": "half"
      },
      {
        "name": "year",
        "label": "Level of study",
        "type": "select",
        "required": false,
        "span": "half",
        "options": [
          {
            "value": "o-level",
            "label": "O Level / Matric"
          },
          {
            "value": "a-level",
            "label": "A Level / Intermediate"
          },
          {
            "value": "undergraduate",
            "label": "Undergraduate"
          },
          {
            "value": "other",
            "label": "Other"
          }
        ]
      },
      {
        "name": "social",
        "label": "Social profile",
        "type": "text",
        "required": false,
        "maxLength": 200,
        "placeholder": "@handle or link",
        "span": "half"
      },
      {
        "name": "motivation",
        "label": "Why do you want to be an Epsilon ambassador?",
        "type": "textarea",
        "required": true,
        "column": true,
        "minLength": 30,
        "maxLength": 1200,
        "span": "full"
      },
      {
        "name": "agree_rules",
        "label": "I agree to follow the Epsilon",
        "linkText": "rules and code of conduct",
        "linkHref": "/rules",
        "type": "consent",
        "required": true,
        "column": true,
        "span": "full"
      },
      {
        "name": "agree_terms",
        "label": "I have read the",
        "linkText": "privacy notice",
        "linkHref": "/privacy",
        "labelAfter": "and agree to Epsilon storing these details.",
        "type": "consent",
        "required": true,
        "column": true,
        "span": "full"
      },
      {
        "name": "guardian_consent",
        "label": "If I am under 18, my parent or guardian has agreed to this application.",
        "type": "consent",
        "required": true,
        "column": true,
        "span": "full"
      }
    ]
  }
}
$form_rules$::jsonb as j)
insert into private.form_rules (form, version, rules)
select f.key, doc.j->>'version', f.value
from doc, jsonb_each(doc.j - 'version') f
on conflict (form) do update set version = excluded.version, rules = excluded.rules, updated_at = now();

-- ---------------------------------------------------------------------
-- 1. Opening / closing windows (registration deadline)
-- ---------------------------------------------------------------------
create table if not exists public.form_windows (
  form       text primary key check (form in ('registration', 'ambassador')),
  is_open    boolean not null default true,
  opens_at   timestamptz,
  closes_at  timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (opens_at is null or closes_at is null or opens_at < closes_at)
);
insert into public.form_windows (form) values ('registration'), ('ambassador') on conflict (form) do nothing;
alter table public.form_windows enable row level security;
revoke all on public.form_windows from anon, authenticated;

create or replace function private.form_is_open(p_form text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((
    select w.is_open
       and (w.opens_at is null or now() >= w.opens_at)
       and (w.closes_at is null or now() < w.closes_at)
    from public.form_windows w where w.form = p_form), false);
$$;

-- Public, read-only status for the website (no personal data).
create or replace function public.form_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'server_time', now(),
    'forms', coalesce(jsonb_object_agg(w.form, jsonb_build_object(
        'open', private.form_is_open(w.form),
        'opens_at', w.opens_at,
        'closes_at', w.closes_at)), '{}'::jsonb))
  from public.form_windows w;
$$;

-- ---------------------------------------------------------------------
-- New columns (nullable: existing rows stay valid and untouched)
-- ---------------------------------------------------------------------
alter table public.registrations
  add column if not exists team_name        text  check (team_name is null or char_length(team_name) between 2 and 60),
  add column if not exists members          jsonb check (members is null or jsonb_typeof(members) = 'array'),
  add column if not exists team_size        int   check (team_size is null or team_size between 1 and 20),
  add column if not exists agree_rules      boolean,
  add column if not exists agree_terms      boolean,
  add column if not exists guardian_consent boolean,
  add column if not exists consent_version  text,
  add column if not exists payload_hash     text,
  add column if not exists anonymised_at    timestamptz;
create index if not exists registrations_team_name_idx on public.registrations (lower(team_name));

alter table public.ambassador_applications
  add column if not exists agree_rules      boolean,
  add column if not exists agree_terms      boolean,
  add column if not exists guardian_consent boolean,
  add column if not exists consent_version  text,
  add column if not exists payload_hash     text,
  add column if not exists anonymised_at    timestamptz;

-- ---------------------------------------------------------------------
-- 4. Atomic rate limiting (fixed 15-minute windows, per hashed IP)
--    INSERT ... ON CONFLICT DO UPDATE takes a row lock, so concurrent
--    requests cannot both read a stale count.
-- ---------------------------------------------------------------------
create table if not exists private.rate_buckets (
  ip_hash      text not null,
  kind         text not null,
  window_start timestamptz not null,
  attempts     int not null default 0,
  primary key (ip_hash, kind, window_start)
);
alter table private.rate_buckets enable row level security;

create or replace function private.hit_rate_limit(p_ip_hash text, p_kind text, p_limit int default 12)
returns boolean language plpgsql volatile set search_path = '' as $$
declare
  n int;
  w timestamptz := date_bin('15 minutes', now(), timestamptz '2000-01-01');
begin
  insert into private.rate_buckets (ip_hash, kind, window_start, attempts)
  values (p_ip_hash, p_kind, w, 1)
  on conflict (ip_hash, kind, window_start) do update set attempts = private.rate_buckets.attempts + 1
  returning attempts into n;
  if random() < 0.02 then
    delete from private.rate_buckets where window_start < now() - interval '1 day';
  end if;
  return n > p_limit;
end $$;

create or replace function private.hash_ip(p_ip text)
returns text language sql stable set search_path = '' as $$
  select case
    when p_ip is null or btrim(p_ip) = '' or char_length(p_ip) > 64 or p_ip !~ '^[0-9A-Fa-f:.]+$' then 'unknown'
    else encode(sha256(convert_to((select ip_salt from private.secrets) || ':' || btrim(p_ip), 'UTF8')), 'hex')
  end;
$$;

-- ---------------------------------------------------------------------
-- 2. Generic validator driven by private.form_rules
--    Returns NULL when valid, otherwise {ok:false, code, message, field}.
-- ---------------------------------------------------------------------
create or replace function private.validate_value(f jsonb, v jsonb, p_prefix text default '')
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  t      text := f->>'type';
  fname  text := f->>'name';
  label  text := p_prefix || (f->>'label');
  req    boolean := coalesce((f->>'required')::boolean, false);
  s      text;
  n      int;
  i      int;
  item   jsonb;
  err    jsonb;
begin
  if t = 'consent' then
    if v is null or v = 'null'::jsonb then
      return case when req then private.form_error('VALIDATION', 'Please tick the box: ' || label, fname) end;
    end if;
    if jsonb_typeof(v) <> 'boolean' then
      return private.form_error('INVALID', label || ' must be true or false.', fname);
    end if;
    if req and v <> 'true'::jsonb then
      return private.form_error('VALIDATION', 'Please tick the box: ' || label, fname);
    end if;
    return null;
  end if;

  if t in ('text', 'textarea', 'email', 'tel', 'select') then
    if v is null or v = 'null'::jsonb then
      return case when req then private.form_error('VALIDATION', label || ' is required.', fname) end;
    end if;
    if jsonb_typeof(v) <> 'string' then
      return private.form_error('INVALID', label || ' must be text.', fname);
    end if;
    s := btrim(v #>> '{}');
    if s = '' then
      return case when req then private.form_error('VALIDATION', label || ' is required.', fname) end;
    end if;
    if (t = 'textarea' and s ~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]')
       or (t <> 'textarea' and s ~ '[\x01-\x1F\x7F]') then
      return private.form_error('VALIDATION', label || ' contains characters that are not allowed.', fname);
    end if;
    if (f ? 'minLength') and char_length(s) < (f->>'minLength')::int then
      return private.form_error('VALIDATION', label || ' must be at least ' || (f->>'minLength') || ' characters.', fname);
    end if;
    if (f ? 'maxLength') and char_length(s) > (f->>'maxLength')::int then
      return private.form_error('VALIDATION', label || ' must be at most ' || (f->>'maxLength') || ' characters.', fname);
    end if;
    if t = 'email' and lower(s) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
      return private.form_error('VALIDATION', 'Enter a valid email address.', fname);
    end if;
    if t = 'tel' and s !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
      return private.form_error('VALIDATION', 'Enter a valid phone number.', fname);
    end if;
    if t = 'select' and not exists (select 1 from jsonb_array_elements(f->'options') o where o->>'value' = s) then
      return private.form_error('VALIDATION', 'Choose one of the listed options for ' || lower(label) || '.', fname);
    end if;
    return null;
  end if;

  if t = 'modules' then
    if v is null or jsonb_typeof(v) <> 'array' then
      return private.form_error('VALIDATION', 'Choose at least one module.', fname);
    end if;
    if exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'string') then
      return private.form_error('INVALID', 'Modules must be a list of module names.', fname);
    end if;
    n := jsonb_array_length(v);
    if n < coalesce((f->>'minItems')::int, 1) or n > coalesce((f->>'maxItems')::int, 7) then
      return private.form_error('VALIDATION', 'Choose between ' || coalesce(f->>'minItems', '1') || ' and ' || coalesce(f->>'maxItems', '7') || ' modules.', fname);
    end if;
    if (select count(distinct e) from jsonb_array_elements_text(v) e) <> n then
      return private.form_error('VALIDATION', 'Each module can only be chosen once.', fname);
    end if;
    if exists (select 1 from jsonb_array_elements_text(v) e
               where not exists (select 1 from public.modules m where m.slug = e and m.active)) then
      return private.form_error('VALIDATION', 'One of the selected modules is not available.', fname);
    end if;
    return null;
  end if;

  if t = 'members' then
    if v is null or jsonb_typeof(v) <> 'array' then
      return private.form_error('VALIDATION', label || ' are required.', fname);
    end if;
    n := jsonb_array_length(v);
    if n < coalesce((f->>'minItems')::int, 0) or n > coalesce((f->>'maxItems')::int, 50) then
      return private.form_error('VALIDATION', 'Teams must have ' || ((f->>'minItems')::int + 1) || ' to ' || ((f->>'maxItems')::int + 1) || ' people including the captain.', fname);
    end if;
    for i in 0 .. n - 1 loop
      item := v->i;
      err := private.validate_object(f->'itemFields', item, '{}'::text[], 'Member ' || (i + 2) || ': ');
      if err is not null then
        return jsonb_set(err, '{field}', to_jsonb(fname));
      end if;
    end loop;
    return null;
  end if;

  return private.form_error('INVALID', 'Unsupported field rule: ' || coalesce(t, 'null'), fname);
end $$;

create or replace function private.validate_object(p_fields jsonb, p_obj jsonb, p_meta text[], p_prefix text default '')
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  k   text;
  f   jsonb;
  err jsonb;
begin
  if p_obj is null or jsonb_typeof(p_obj) <> 'object' then
    return private.form_error('INVALID', p_prefix || 'The form data was not understood.');
  end if;
  -- Reject unknown fields.
  for k in select jsonb_object_keys(p_obj) loop
    if k <> all (p_meta) and not exists (select 1 from jsonb_array_elements(p_fields) x where x->>'name' = k) then
      return private.form_error('INVALID', p_prefix || 'Unexpected field: ' || left(k, 40));
    end if;
  end loop;
  for f in select * from jsonb_array_elements(p_fields) loop
    err := private.validate_value(f, p_obj->(f->>'name'), p_prefix);
    if err is not null then return err; end if;
  end loop;
  return null;
end $$;

-- Trimmed / lower-cased copy containing only known fields.
create or replace function private.normalise_object(p_fields jsonb, p_obj jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  f   jsonb;
  v   jsonb;
  out jsonb := '{}'::jsonb;
begin
  for f in select * from jsonb_array_elements(p_fields) loop
    v := p_obj->(f->>'name');
    continue when v is null or v = 'null'::jsonb;
    if jsonb_typeof(v) = 'string' then
      if btrim(v #>> '{}') = '' then continue; end if;
      v := to_jsonb(case when f->>'type' = 'email' then lower(btrim(v #>> '{}')) else btrim(v #>> '{}') end);
    elsif f->>'type' = 'members' then
      v := coalesce((select jsonb_agg(private.normalise_object(f->'itemFields', e) order by o)
                     from jsonb_array_elements(v) with ordinality as t(e, o)), '[]'::jsonb);
    end if;
    out := out || jsonb_build_object(f->>'name', v);
  end loop;
  return out;
end $$;

-- Checks shared by both forms. NULL = ok.
create or replace function private.check_envelope(payload jsonb)
returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    return private.form_error('INVALID', 'The form data was not understood.');
  end if;
  if octet_length(payload::text) > 30000 then
    return private.form_error('INVALID', 'The form is too large.');
  end if;
  if payload ? 'website' and (jsonb_typeof(payload->'website') <> 'string' or payload->>'website' <> '') then
    return private.form_error('SPAM', 'Your submission could not be accepted.');
  end if;
  if (case when jsonb_typeof(payload->'elapsed_ms') = 'number'
           then (payload->>'elapsed_ms')::numeric < 3000 else true end) then
    return private.form_error('TOO_FAST', 'That was very fast — please review your details and submit again.');
  end if;
  if (case when jsonb_typeof(payload->'client_token') = 'string'
           then payload->>'client_token' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' else true end) then
    return private.form_error('INVALID', 'The form session is invalid. Please reload the page.');
  end if;
  return null;
end $$;

-- =====================================================================
-- 3/5. Submission functions — callable ONLY by the service role, i.e. by
-- the `submit` Edge Function after it has verified the CAPTCHA.
-- =====================================================================
create or replace function public.submit_registration_v2(payload jsonb, p_client_ip text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_ip    text := private.hash_ip(p_client_ip);
  v_rules jsonb;
  v_ver   text;
  v_err   jsonb;
  v_norm  jsonb;
  v_hash  text;
  v_token uuid;
  v_code  text;
  v_prev  text;
  v_extra jsonb;
begin
  -- Counted BEFORE validation and outside the inner block, so invalid or
  -- failing attempts still use up the limit (nothing below can roll it back).
  if private.hit_rate_limit(v_ip, 'registration') then
    return private.form_error('RATE_LIMITED', 'Too many attempts from your network. Please wait 15 minutes and try again.');
  end if;

  begin
    v_err := private.check_envelope(payload);
    if v_err is not null then return v_err; end if;

    if not private.form_is_open('registration') then
      return private.form_error('CLOSED', 'Registration is closed. Submissions are no longer accepted.');
    end if;

    select rules, version into v_rules, v_ver from private.form_rules where form = 'registration';
    v_err := private.validate_object(v_rules->'fields', payload, array['client_token', 'elapsed_ms', 'website']);
    if v_err is not null then return v_err; end if;

    v_norm  := private.normalise_object(v_rules->'fields', payload);
    v_hash  := encode(sha256(convert_to(v_norm::text, 'UTF8')), 'hex');
    v_token := (payload->>'client_token')::uuid;

    -- Idempotent retry: same token AND same data -> same ID.
    select registration_code, payload_hash into v_code, v_prev from public.registrations where client_token = v_token;
    if v_code is not null then
      if v_prev is not distinct from v_hash then
        return jsonb_build_object('ok', true, 'id', v_code, 'retry', true);
      end if;
      return private.form_error('TOKEN_REUSED', 'This form was already submitted with different details. Reload the page to start a new registration.');
    end if;

    if exists (select 1 from public.registrations where email = v_norm->>'email') then
      return private.form_error('DUPLICATE', 'A team is already registered with this captain email address. Contact the organisers if you need to change it.', 'email');
    end if;

    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_extra
    from jsonb_each(v_norm) e
    where exists (select 1 from jsonb_array_elements(v_rules->'fields') x
                  where x->>'name' = e.key and not coalesce((x->>'column')::boolean, false));

    for attempt in 1..5 loop
      begin
        v_code := private.random_code('EPS27-');
        insert into public.registrations
          (registration_code, team_name, full_name, email, phone, institution, modules, members, team_size,
           consent, agree_rules, agree_terms, guardian_consent, consent_version, extra, client_token, ip_hash, payload_hash)
        values
          (v_code, v_norm->>'team_name', v_norm->>'full_name', v_norm->>'email', v_norm->>'phone', v_norm->>'institution',
           array(select jsonb_array_elements_text(v_norm->'modules')), v_norm->'members', 1 + jsonb_array_length(v_norm->'members'),
           true, true, true, true, v_ver, v_extra, v_token, v_ip, v_hash);
        return jsonb_build_object('ok', true, 'id', v_code);
      exception when unique_violation then
        -- A concurrent request committed first: decide which constraint won.
        select registration_code, payload_hash into v_code, v_prev from public.registrations where client_token = v_token;
        if v_code is not null then
          if v_prev is not distinct from v_hash then
            return jsonb_build_object('ok', true, 'id', v_code, 'retry', true);
          end if;
          return private.form_error('TOKEN_REUSED', 'This form was already submitted with different details. Reload the page to start a new registration.');
        end if;
        if exists (select 1 from public.registrations where email = v_norm->>'email') then
          return private.form_error('DUPLICATE', 'A team is already registered with this captain email address.', 'email');
        end if;
        -- otherwise the random code collided: try again
      end;
    end loop;
    return private.form_error('SERVER', 'We could not save your registration. Please try again.');
  exception when others then
    raise warning 'submit_registration_v2 failed: % %', sqlstate, sqlerrm;
    return private.form_error('SERVER', 'We could not save your registration. Please try again.');
  end;
end $$;

create or replace function public.submit_ambassador_v2(payload jsonb, p_client_ip text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_ip    text := private.hash_ip(p_client_ip);
  v_rules jsonb;
  v_ver   text;
  v_err   jsonb;
  v_norm  jsonb;
  v_hash  text;
  v_token uuid;
  v_code  text;
  v_prev  text;
  v_extra jsonb;
begin
  if private.hit_rate_limit(v_ip, 'ambassador') then
    return private.form_error('RATE_LIMITED', 'Too many attempts from your network. Please wait 15 minutes and try again.');
  end if;

  begin
    v_err := private.check_envelope(payload);
    if v_err is not null then return v_err; end if;

    if not private.form_is_open('ambassador') then
      return private.form_error('CLOSED', 'Ambassador applications are closed.');
    end if;

    select rules, version into v_rules, v_ver from private.form_rules where form = 'ambassador';
    v_err := private.validate_object(v_rules->'fields', payload, array['client_token', 'elapsed_ms', 'website']);
    if v_err is not null then return v_err; end if;

    v_norm  := private.normalise_object(v_rules->'fields', payload);
    v_hash  := encode(sha256(convert_to(v_norm::text, 'UTF8')), 'hex');
    v_token := (payload->>'client_token')::uuid;

    select application_code, payload_hash into v_code, v_prev from public.ambassador_applications where client_token = v_token;
    if v_code is not null then
      if v_prev is not distinct from v_hash then
        return jsonb_build_object('ok', true, 'id', v_code, 'retry', true);
      end if;
      return private.form_error('TOKEN_REUSED', 'This form was already submitted with different details. Reload the page to start again.');
    end if;

    if exists (select 1 from public.ambassador_applications where email = v_norm->>'email') then
      return private.form_error('DUPLICATE', 'An application with this email address already exists.', 'email');
    end if;

    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_extra
    from jsonb_each(v_norm) e
    where exists (select 1 from jsonb_array_elements(v_rules->'fields') x
                  where x->>'name' = e.key and not coalesce((x->>'column')::boolean, false));

    for attempt in 1..5 loop
      begin
        v_code := private.random_code('AMB27-');
        insert into public.ambassador_applications
          (application_code, full_name, email, phone, institution, motivation,
           consent, agree_rules, agree_terms, guardian_consent, consent_version, extra, client_token, ip_hash, payload_hash)
        values
          (v_code, v_norm->>'full_name', v_norm->>'email', v_norm->>'phone', v_norm->>'institution', v_norm->>'motivation',
           true, true, true, true, v_ver, v_extra, v_token, v_ip, v_hash);
        return jsonb_build_object('ok', true, 'id', v_code);
      exception when unique_violation then
        select application_code, payload_hash into v_code, v_prev from public.ambassador_applications where client_token = v_token;
        if v_code is not null then
          if v_prev is not distinct from v_hash then
            return jsonb_build_object('ok', true, 'id', v_code, 'retry', true);
          end if;
          return private.form_error('TOKEN_REUSED', 'This form was already submitted with different details. Reload the page to start again.');
        end if;
        if exists (select 1 from public.ambassador_applications where email = v_norm->>'email') then
          return private.form_error('DUPLICATE', 'An application with this email address already exists.', 'email');
        end if;
      end;
    end loop;
    return private.form_error('SERVER', 'We could not save your application. Please try again.');
  exception when others then
    raise warning 'submit_ambassador_v2 failed: % %', sqlstate, sqlerrm;
    return private.form_error('SERVER', 'We could not save your application. Please try again.');
  end;
end $$;

-- =====================================================================
-- 6. Administrator MFA, enforced by the database
-- =====================================================================
create or replace function public.is_admin_mfa()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() and coalesce((select auth.jwt()->>'aal'), '') = 'aal2';
$$;

-- Lets the admin UI decide which screen to show (own status only).
create or replace function public.admin_account_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('is_admin', public.is_admin(), 'aal', coalesce((select auth.jwt()->>'aal'), 'aal1'));
$$;

-- RESTRICTIVE policies are AND-ed with the existing ones: existing rules
-- still apply, and additionally the session must have passed MFA.
drop policy if exists "admin requires mfa" on public.registrations;
create policy "admin requires mfa" on public.registrations as restrictive
  for all to authenticated using ((select public.is_admin_mfa())) with check ((select public.is_admin_mfa()));
drop policy if exists "admin requires mfa" on public.ambassador_applications;
create policy "admin requires mfa" on public.ambassador_applications as restrictive
  for all to authenticated using ((select public.is_admin_mfa())) with check ((select public.is_admin_mfa()));
drop policy if exists "admin requires mfa" on public.status_log;
create policy "admin requires mfa" on public.status_log as restrictive
  for all to authenticated using ((select public.is_admin_mfa()));

grant select on public.form_windows to authenticated;
drop policy if exists "admins read form windows" on public.form_windows;
create policy "admins read form windows" on public.form_windows
  for select to authenticated using ((select public.is_admin_mfa()));

-- Stats now also require MFA and report team numbers.
create or replace function public.admin_stats()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not public.is_admin_mfa() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'total',  (select count(*) from public.registrations where anonymised_at is null),
    'participants', (select coalesce(sum(coalesce(team_size, 1)), 0) from public.registrations where anonymised_at is null),
    'today',  (select count(*) from public.registrations where created_at >= date_trunc('day', now())),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                  from (select status, count(*) n from public.registrations group by status) s),
    'by_module', (select coalesce(jsonb_object_agg(m.slug,
                    (select count(*) from public.registrations r where m.slug = any (r.modules))), '{}'::jsonb)
                  from public.modules m),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'n',
                 (select count(*) from public.registrations r where r.created_at::date = d::date)) order by d), '[]'::jsonb)
               from generate_series(current_date - 13, current_date, interval '1 day') d),
    'ambassadors', jsonb_build_object(
      'total', (select count(*) from public.ambassador_applications where anonymised_at is null),
      'by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                    from (select status, count(*) n from public.ambassador_applications group by status) s))
  );
end $$;

-- Change the opening window / deadline (admins with MFA only).
create or replace function public.admin_set_form_window(p_form text, p_is_open boolean, p_opens_at timestamptz default null, p_closes_at timestamptz default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_admin_mfa() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if p_form not in ('registration', 'ambassador') then
    raise exception 'Unknown form' using errcode = '22023';
  end if;
  if p_opens_at is not null and p_closes_at is not null and p_opens_at >= p_closes_at then
    raise exception 'The opening time must be before the deadline' using errcode = '22023';
  end if;
  update public.form_windows
     set is_open = p_is_open, opens_at = p_opens_at, closes_at = p_closes_at, updated_at = now(), updated_by = (select auth.uid())
   where form = p_form;
  return public.form_status();
end $$;

-- =====================================================================
-- 15. Data retention: anonymise (not delete) personal data
-- =====================================================================
create or replace function public.admin_anonymise(p_form text, p_ids uuid[] default null, p_submitted_before timestamptz default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  n int;
begin
  if not public.is_admin_mfa() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if (p_ids is null) = (p_submitted_before is null) then
    raise exception 'Give either record ids or a cut-off date' using errcode = '22023';
  end if;
  if p_form = 'registration' then
    with t as (
      update public.registrations r set
        full_name = '[removed]', email = 'removed-' || r.id || '@invalid.local', phone = '',
        institution = '[removed]', team_name = case when r.team_name is null then null else '[removed]' end,
        members = case when r.members is null then null else '[]'::jsonb end,
        extra = '{}'::jsonb, admin_notes = null, user_agent = null, ip_hash = null, anonymised_at = now()
      where r.anonymised_at is null
        and (r.id = any (p_ids) or r.created_at < p_submitted_before)
      returning r.id, r.status)
    insert into public.status_log (table_name, record_id, old_status, new_status, changed_by)
    select 'registrations', id, status, 'anonymised', (select auth.uid()) from t;
  elsif p_form = 'ambassador' then
    with t as (
      update public.ambassador_applications a set
        full_name = '[removed]', email = 'removed-' || a.id || '@invalid.local', phone = '',
        institution = '[removed]', motivation = '[removed under the Epsilon data-retention policy]',
        extra = '{}'::jsonb, admin_notes = null, user_agent = null, ip_hash = null, anonymised_at = now()
      where a.anonymised_at is null
        and (a.id = any (p_ids) or a.created_at < p_submitted_before)
      returning a.id, a.status)
    insert into public.status_log (table_name, record_id, old_status, new_status, changed_by)
    select 'ambassador_applications', id, status, 'anonymised', (select auth.uid()) from t;
  else
    raise exception 'Unknown form' using errcode = '22023';
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- =====================================================================
-- Function permissions
-- =====================================================================
-- 3. The old v1 functions accepted calls from the public and trusted
-- request headers for IPs. They are kept (not dropped) but closed.
revoke all on function public.submit_registration(jsonb) from public;
revoke all on function public.submit_ambassador_application(jsonb) from public;
do $$ begin
  execute 'revoke all on function public.submit_registration(jsonb) from anon, authenticated';
  execute 'revoke all on function public.submit_ambassador_application(jsonb) from anon, authenticated';
end $$;

revoke all on function public.submit_registration_v2(jsonb, text) from public;
revoke all on function public.submit_ambassador_v2(jsonb, text) from public;
revoke all on function public.form_status() from public;
revoke all on function public.is_admin_mfa() from public;
revoke all on function public.admin_account_status() from public;
revoke all on function public.admin_stats() from public;
revoke all on function public.admin_set_form_window(text, boolean, timestamptz, timestamptz) from public;
revoke all on function public.admin_anonymise(text, uuid[], timestamptz) from public;
do $$ begin
  execute 'revoke all on function public.submit_registration_v2(jsonb, text) from anon, authenticated';
  execute 'revoke all on function public.submit_ambassador_v2(jsonb, text) from anon, authenticated';
  execute 'grant execute on function public.submit_registration_v2(jsonb, text) to service_role';
  execute 'grant execute on function public.submit_ambassador_v2(jsonb, text) to service_role';
  execute 'grant execute on function public.form_status() to anon, authenticated';
  execute 'grant execute on function public.is_admin_mfa() to authenticated';
  execute 'grant execute on function public.admin_account_status() to authenticated';
  execute 'revoke all on function public.admin_stats() from anon';
  execute 'grant execute on function public.admin_stats() to authenticated';
  execute 'revoke all on function public.admin_set_form_window(text, boolean, timestamptz, timestamptz) from anon';
  execute 'grant execute on function public.admin_set_form_window(text, boolean, timestamptz, timestamptz) to authenticated';
  execute 'revoke all on function public.admin_anonymise(text, uuid[], timestamptz) from anon';
  execute 'grant execute on function public.admin_anonymise(text, uuid[], timestamptz) to authenticated';
end $$;
revoke all on all functions in schema private from public;
revoke all on all tables in schema private from public;
do $$ begin
  execute 'revoke all on all tables in schema private from anon, authenticated';
end $$;
