-- =====================================================================
-- Epsilon 2026 — 003: secure submission + admin statistics functions
-- =====================================================================

-- ---------- private helpers (not reachable through the API) ----------

create or replace function private.form_error(p_code text, p_message text, p_field text default null)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('ok', false, 'code', p_code, 'message', p_message, 'field', p_field));
$$;

-- Short human-friendly code, e.g. EPS27-K7Q2MX (no 0/O/1/I to avoid confusion).
create or replace function private.random_code(p_prefix text)
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := uuid_send(gen_random_uuid());
  s text := '';
begin
  for i in 0..5 loop
    s := s || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return p_prefix || s;
end $$;

-- Hash of the caller's IP (from the API gateway headers). We never store raw IPs.
create or replace function private.client_ip_hash()
returns text language plpgsql stable set search_path = '' as $$
declare
  h json;
  ip text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;
  ip := coalesce(h->>'cf-connecting-ip', h->>'x-real-ip', split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1));
  ip := nullif(btrim(ip), '');
  if ip is null then return null; end if;
  return encode(sha256(convert_to('epsilon-2026:' || ip, 'UTF8')), 'hex');
end $$;

-- Rate limit: at most 5 submissions per IP per form every 10 minutes.
create or replace function private.is_throttled(p_ip_hash text, p_kind text)
returns boolean language plpgsql volatile set search_path = '' as $$
begin
  if p_ip_hash is null then return false; end if;
  delete from private.submission_throttle where created_at < now() - interval '1 day';
  return (
    select count(*) >= 5 from private.submission_throttle
    where ip_hash = p_ip_hash and kind = p_kind and created_at > now() - interval '10 minutes'
  );
end $$;

-- Configurable fields land in `extra`: allow only short text / booleans.
create or replace function private.valid_extra(p jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object'
     and octet_length(p::text) <= 8000
     and (select count(*) from jsonb_object_keys(p)) <= 25
     and not exists (
       select 1 from jsonb_each(p) e
       where e.key !~ '^[a-z][a-z0-9_]{0,39}$'
          or jsonb_typeof(e.value) not in ('string', 'boolean')
          or (jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') > 1000)
     );
$$;

-- Shared checks for both public forms. Returns NULL when everything is fine.
create or replace function private.check_common(payload jsonb, p_kind text)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare
  v_elapsed bigint;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    return private.form_error('INVALID', 'The form data was not understood.');
  end if;
  if octet_length(payload::text) > 20000 then
    return private.form_error('INVALID', 'The form is too large.');
  end if;
  -- Honeypot: hidden field that only bots fill in.
  if coalesce(payload->>'website', '') <> '' then
    return private.form_error('SPAM', 'Your submission could not be accepted.');
  end if;
  -- Humans take more than 3 seconds to fill a form.
  v_elapsed := case when coalesce(payload->>'elapsed_ms', '') ~ '^[0-9]{1,12}$'
                    then (payload->>'elapsed_ms')::bigint else 0 end;
  if v_elapsed < 3000 then
    return private.form_error('TOO_FAST', 'That was very fast — please review your details and submit again.');
  end if;
  if coalesce(payload->>'client_token', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return private.form_error('INVALID', 'The form session is invalid. Please reload the page.');
  end if;
  return null;
end $$;

create or replace function private.check_person(payload jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_name  text := btrim(coalesce(payload->>'full_name', ''));
  v_email text := lower(btrim(coalesce(payload->>'email', '')));
  v_phone text := btrim(coalesce(payload->>'phone', ''));
  v_inst  text := btrim(coalesce(payload->>'institution', ''));
begin
  if char_length(v_name) not between 2 and 120 then
    return private.form_error('VALIDATION', 'Full name must be 2–120 characters.', 'full_name');
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
    return private.form_error('VALIDATION', 'Enter a valid email address.', 'email');
  end if;
  if v_phone !~ '^\+?[0-9][0-9 ()-]{6,19}$' then
    return private.form_error('VALIDATION', 'Enter a valid phone number.', 'phone');
  end if;
  if char_length(v_inst) not between 2 and 160 then
    return private.form_error('VALIDATION', 'Institution must be 2–160 characters.', 'institution');
  end if;
  if coalesce(payload->>'consent', '') <> 'true' then
    return private.form_error('VALIDATION', 'Please confirm the consent checkbox.', 'consent');
  end if;
  if not private.valid_extra(coalesce(payload->'extra', '{}'::jsonb)) then
    return private.form_error('VALIDATION', 'Some optional answers are too long or invalid.');
  end if;
  return null;
end $$;

-- Request metadata (truncated user agent) for admin context.
create or replace function private.user_agent()
returns text language plpgsql stable set search_path = '' as $$
begin
  return left(nullif(current_setting('request.headers', true), '')::json->>'user-agent', 300);
exception when others then
  return null;
end $$;

-- =====================================================================
-- PUBLIC: submit_registration(payload jsonb) -> jsonb
-- The ONLY way the public can create a registration.
-- =====================================================================
create or replace function public.submit_registration(payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err     jsonb;
  v_token   uuid;
  v_code    text;
  v_ip      text;
  v_modules text[];
  v_bad     int;
  v_email   text := lower(btrim(coalesce(payload->>'email', '')));
begin
  v_err := private.check_common(payload, 'registration');
  if v_err is not null then return v_err; end if;
  v_token := (payload->>'client_token')::uuid;

  -- Same form submitted twice (double click / network retry): return the original ID.
  select registration_code into v_code from public.registrations where client_token = v_token;
  if v_code is not null then
    return jsonb_build_object('ok', true, 'id', v_code, 'retry', true);
  end if;

  v_ip := private.client_ip_hash();
  if private.is_throttled(v_ip, 'registration') then
    return private.form_error('RATE_LIMITED', 'Too many submissions from your network. Please wait 10 minutes and try again.');
  end if;

  v_err := private.check_person(payload);
  if v_err is not null then return v_err; end if;

  -- Modules: non-empty array of known, active module slugs.
  if jsonb_typeof(payload->'modules') is distinct from 'array' then
    return private.form_error('VALIDATION', 'Choose at least one module.', 'modules');
  end if;
  select coalesce(array_agg(distinct m), '{}') into v_modules
  from jsonb_array_elements_text(payload->'modules') as m;
  if cardinality(v_modules) = 0 or cardinality(v_modules) > 7 then
    return private.form_error('VALIDATION', 'Choose between 1 and 7 modules.', 'modules');
  end if;
  select count(*) into v_bad from unnest(v_modules) s
  where not exists (select 1 from public.modules pm where pm.slug = s and pm.active);
  if v_bad > 0 then
    return private.form_error('VALIDATION', 'One of the selected modules is not available.', 'modules');
  end if;

  if exists (select 1 from public.registrations where email = v_email) then
    return private.form_error('DUPLICATE', 'This email address is already registered. Contact the organisers if you need to change your registration.', 'email');
  end if;

  for attempt in 1..5 loop
    begin
      v_code := private.random_code('EPS27-');
      insert into public.registrations
        (registration_code, full_name, email, phone, institution, modules, consent, extra, client_token, ip_hash, user_agent)
      values
        (v_code, btrim(payload->>'full_name'), v_email, btrim(payload->>'phone'), btrim(payload->>'institution'),
         v_modules, true, coalesce(payload->'extra', '{}'::jsonb), v_token, v_ip, private.user_agent());
      if v_ip is not null then
        insert into private.submission_throttle (ip_hash, kind) values (v_ip, 'registration');
      end if;
      return jsonb_build_object('ok', true, 'id', v_code);
    exception when unique_violation then
      -- Race: the same email/token arrived at the same moment.
      if exists (select 1 from public.registrations where client_token = v_token) then
        return jsonb_build_object('ok', true, 'id',
          (select registration_code from public.registrations where client_token = v_token), 'retry', true);
      end if;
      if exists (select 1 from public.registrations where email = v_email) then
        return private.form_error('DUPLICATE', 'This email address is already registered.', 'email');
      end if;
      -- Otherwise the random code collided: loop and try a new one.
    end;
  end loop;
  return private.form_error('SERVER', 'We could not save your registration. Please try again.');
end $$;

-- =====================================================================
-- PUBLIC: submit_ambassador_application(payload jsonb) -> jsonb
-- =====================================================================
create or replace function public.submit_ambassador_application(payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_err   jsonb;
  v_token uuid;
  v_code  text;
  v_ip    text;
  v_email text := lower(btrim(coalesce(payload->>'email', '')));
  v_motivation text := btrim(coalesce(payload->>'motivation', ''));
begin
  v_err := private.check_common(payload, 'ambassador');
  if v_err is not null then return v_err; end if;
  v_token := (payload->>'client_token')::uuid;

  select application_code into v_code from public.ambassador_applications where client_token = v_token;
  if v_code is not null then
    return jsonb_build_object('ok', true, 'id', v_code, 'retry', true);
  end if;

  v_ip := private.client_ip_hash();
  if private.is_throttled(v_ip, 'ambassador') then
    return private.form_error('RATE_LIMITED', 'Too many submissions from your network. Please wait 10 minutes and try again.');
  end if;

  v_err := private.check_person(payload);
  if v_err is not null then return v_err; end if;
  if char_length(v_motivation) not between 30 and 1200 then
    return private.form_error('VALIDATION', 'Tell us a little more (30–1200 characters).', 'motivation');
  end if;

  if exists (select 1 from public.ambassador_applications where email = v_email) then
    return private.form_error('DUPLICATE', 'An application with this email address already exists.', 'email');
  end if;

  for attempt in 1..5 loop
    begin
      v_code := private.random_code('AMB27-');
      insert into public.ambassador_applications
        (application_code, full_name, email, phone, institution, motivation, consent, extra, client_token, ip_hash, user_agent)
      values
        (v_code, btrim(payload->>'full_name'), v_email, btrim(payload->>'phone'), btrim(payload->>'institution'),
         v_motivation, true, coalesce(payload->'extra', '{}'::jsonb), v_token, v_ip, private.user_agent());
      if v_ip is not null then
        insert into private.submission_throttle (ip_hash, kind) values (v_ip, 'ambassador');
      end if;
      return jsonb_build_object('ok', true, 'id', v_code);
    exception when unique_violation then
      if exists (select 1 from public.ambassador_applications where client_token = v_token) then
        return jsonb_build_object('ok', true, 'id',
          (select application_code from public.ambassador_applications where client_token = v_token), 'retry', true);
      end if;
      if exists (select 1 from public.ambassador_applications where email = v_email) then
        return private.form_error('DUPLICATE', 'An application with this email address already exists.', 'email');
      end if;
    end;
  end loop;
  return private.form_error('SERVER', 'We could not save your application. Please try again.');
end $$;

-- =====================================================================
-- ADMIN: dashboard statistics (refuses non-admins)
-- =====================================================================
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'total',  (select count(*) from public.registrations),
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
      'total', (select count(*) from public.ambassador_applications),
      'by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                    from (select status, count(*) n from public.ambassador_applications group by status) s))
  );
end $$;

-- ---------- function permissions ----------
revoke all on function public.submit_registration(jsonb) from public;
revoke all on function public.submit_ambassador_application(jsonb) from public;
revoke all on function public.admin_stats() from public;
do $$ begin
  execute 'revoke all on function public.admin_stats() from anon';
  execute 'grant execute on function public.submit_registration(jsonb) to anon, authenticated';
  execute 'grant execute on function public.submit_ambassador_application(jsonb) to anon, authenticated';
  execute 'grant execute on function public.admin_stats() to authenticated';
end $$;

-- Private helper functions: callable only by the function owner.
revoke all on all functions in schema private from public;
