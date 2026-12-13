-- =====================================================================
-- 007  Epsilon VII registration update
-- ---------------------------------------------------------------------
--  1. Team members now give an email address and contact number.
--  2. ONE registration per participant: every email (team leader AND
--     members) is unique across all registrations, enforced by a
--     PRIMARY KEY in private.registration_participants — safe against
--     refreshes, double clicks and simultaneous submissions.
--  3. Clearer module messages (min 1, max 4) and "team leader" wording.
--  4. "Study Level" labels; "university" removed from the institution label.
--  5. Final registration deadline 8 January 2027, 23:59 Pakistan time
--     (only set if no deadline has been chosen yet in the admin dashboard).
--
-- Additive: no existing registration is changed or deleted, and no
-- existing RLS policy is relaxed. Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Form rules (same JSON as src/config/form-rules.json; npm test checks it)
-- ---------------------------------------------------------------------
with doc as (select $form_rules$
{
  "version": "2026-12-10-v2",
  "registration": {
    "fields": [
      { "name": "team_name", "label": "Team name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 60, "span": "full" },
      { "name": "full_name", "label": "Team leader's full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "captain_level", "label": "Team leader's study level", "type": "select", "required": true, "span": "half", "placeholder": "Study Level",
        "options": [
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
-- 2. One row per registered participant. Not reachable through the API.
-- ---------------------------------------------------------------------
create table if not exists private.registration_participants (
  email           text primary key check (email = lower(btrim(email)) and email <> ''),
  registration_id uuid not null references public.registrations (id) on delete cascade,
  role            text not null check (role in ('leader', 'member')),
  created_at      timestamptz not null default now()
);
create index if not exists registration_participants_reg_idx on private.registration_participants (registration_id);
alter table private.registration_participants enable row level security;
revoke all on private.registration_participants from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on private.registration_participants from anon, authenticated';
  end if;
end $$;

-- Existing registrations keep their place (leaders, plus members if they had emails).
insert into private.registration_participants (email, registration_id, role)
select lower(btrim(r.email)), r.id, 'leader'
from public.registrations r
where r.anonymised_at is null and coalesce(btrim(r.email), '') <> ''
on conflict (email) do nothing;

insert into private.registration_participants (email, registration_id, role)
select distinct on (lower(btrim(m->>'email'))) lower(btrim(m->>'email')), r.id, 'member'
from public.registrations r,
     jsonb_array_elements(case when jsonb_typeof(r.members) = 'array' then r.members else '[]'::jsonb end) m
where r.anonymised_at is null and coalesce(btrim(m->>'email'), '') <> ''
on conflict (email) do nothing;

-- First already-registered email from a list (NULL if none).
create or replace function private.registered_email(p_emails text[])
returns text language sql stable set search_path = '' as $$
  select coalesce(
    (select p.email from private.registration_participants p
      where p.email = any (p_emails) order by array_position(p_emails, p.email) limit 1),
    (select r.email from public.registrations r
      where r.email = any (p_emails) and r.anonymised_at is null limit 1));
$$;

-- When a record is anonymised (data-retention or deletion request), its
-- participants are released so they could register again in future.
create or replace function private.release_participants()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.anonymised_at is not null and old.anonymised_at is null then
    delete from private.registration_participants where registration_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists registrations_release_participants on public.registrations;
create trigger registrations_release_participants
  after update of anonymised_at on public.registrations
  for each row execute function private.release_participants();

-- ---------------------------------------------------------------------
-- 3. Validator with clearer messages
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
    if n = 0 then
      return private.form_error('VALIDATION', 'Please select at least one module (maximum ' || coalesce(f->>'maxItems', '7') || ').', fname);
    end if;
    if n > coalesce((f->>'maxItems')::int, 7) then
      return private.form_error('VALIDATION', 'A team can select at most ' || coalesce(f->>'maxItems', '7') || ' modules. You selected ' || n || '.', fname);
    end if;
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
      return private.form_error('VALIDATION', 'Teams must have ' || ((f->>'minItems')::int + 1) || ' to ' || ((f->>'maxItems')::int + 1) || ' people including the team leader.', fname);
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

-- ---------------------------------------------------------------------
-- 4. Registration submission with participant-level uniqueness
--    (same signature; still callable only by service_role and through
--     submit_registration_public from migration 005)
-- ---------------------------------------------------------------------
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
  v_id     uuid;
  v_emails text[];
  v_dup    text;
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

    -- Every participant (team leader + members) is identified by email.
    v_emails := array[v_norm->>'email'] || coalesce(array(
      select m->>'email' from jsonb_array_elements(v_norm->'members') with ordinality as t(m, o)
      where coalesce(m->>'email', '') <> '' order by o), '{}'::text[]);

    select e into v_dup from unnest(v_emails) e group by e having count(*) > 1 limit 1;
    if v_dup is not null then
      return private.form_error('VALIDATION', 'Each person in the team needs a different email address: ' || v_dup || ' is used more than once.', 'members');
    end if;

    v_dup := private.registered_email(v_emails);
    if v_dup is not null then
      return private.form_error('DUPLICATE',
        'The email address ' || v_dup || ' is already registered in another team. Each participant can be registered only once. Contact the organisers if a registration needs to be changed.',
        case when v_dup = v_norm->>'email' then 'email' else 'members' end);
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
           true, true, true, true, v_ver, v_extra, v_token, v_ip, v_hash)
        returning id into v_id;
        -- The PRIMARY KEY on email makes this safe even for simultaneous submissions:
        -- the second transaction waits, then fails here and is rolled back as a whole.
        insert into private.registration_participants (email, registration_id, role)
        select e, v_id, case when o = 1 then 'leader' else 'member' end
        from unnest(v_emails) with ordinality as t(e, o);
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
        v_dup := private.registered_email(v_emails);
        if v_dup is not null then
          return private.form_error('DUPLICATE',
            'The email address ' || v_dup || ' is already registered in another team. Each participant can be registered only once.',
            case when v_dup = v_norm->>'email' then 'email' else 'members' end);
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

-- ---------------------------------------------------------------------
-- 5. Final deadline: 8 January 2027 23:59:59 Pakistan time (UTC+5)
-- ---------------------------------------------------------------------
update public.form_windows
set closes_at = '2027-01-08 23:59:59+05'
where form = 'registration' and closes_at is null;

-- ---------------------------------------------------------------------
-- Permissions (unchanged policy: private functions are never public)
-- ---------------------------------------------------------------------
revoke all on function private.registered_email(text[]) from public;
revoke all on function private.release_participants() from public;
revoke all on function public.submit_registration_v2(jsonb, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.submit_registration_v2(jsonb, text) from anon, authenticated';
    execute 'grant execute on function public.submit_registration_v2(jsonb, text) to service_role';
  end if;
end $$;
