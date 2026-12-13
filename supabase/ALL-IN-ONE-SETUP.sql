-- =====================================================================
-- EPSILON VII — COMPLETE DATABASE SETUP (all 11 migrations in one file)
--
-- Use this on a NEW, EMPTY Supabase project:
--   Supabase -> SQL Editor -> New query -> paste this WHOLE file -> Run.
-- Wait for "Success. No rows returned" (it can take ~10-20 seconds).
--
-- It creates the registrations table, security rules (RLS), the submit
-- functions, accounts, the admin system and the Google Sheets export.
-- It is the same SQL as the 11 files in supabase/migrations/, in order.
-- Safe to run again. If you already ran an older version of this file,
-- you only need the newer migrations (e.g. 20261213000011_team_size_modules.sql).
-- Contains no keys or passwords.
-- =====================================================================



-- #####################################################################
-- FILE: 20261208000001_schema.sql
-- #####################################################################

-- =====================================================================
-- Epsilon 2026 — 001: tables
-- Run in order. Safe to read top-to-bottom; every table gets RLS in 002.
-- =====================================================================

-- Helpers that must NOT be callable through the public API live here.
create schema if not exists private;

-- ---------------------------------------------------------------------
-- Modules (public, read-only reference data)
-- Slugs must match src/config/modules.ts
-- ---------------------------------------------------------------------
create table if not exists public.modules (
  slug        text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  name        text not null,
  discipline  text not null,
  sort_order  int  not null,
  active      boolean not null default true
);

insert into public.modules (slug, name, discipline, sort_order) values
  ('cosmic-aftermath',      'Cosmic Aftermath',      'Physics',                   1),
  ('organic-odyssey',       'Organic Odyssey',       'Biology & Chemistry',       2),
  ('logical-labyrinth',     'Logical Labyrinth',     'Mathematics',               3),
  ('mecha-forge',           'Mecha Forge',           'Robotics',                  4),
  ('binary-breakdown',      'Binary Breakdown',      'Coding',                    5),
  ('neural-paradox',        'Neural Paradox',        'Psychology & Criminology',  6),
  ('industrial-insurgence', 'Industrial Insurgence', 'Industry & Innovation',     7)
on conflict (slug) do update
  set name = excluded.name, discipline = excluded.discipline, sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------
-- Administrators. Rows can ONLY be added from the SQL editor / service role.
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Participant registrations
-- ---------------------------------------------------------------------
create table if not exists public.registrations (
  id                uuid primary key default gen_random_uuid(),
  registration_code text not null unique,
  full_name         text not null check (char_length(full_name) between 2 and 120),
  email             text not null check (email = lower(email) and char_length(email) <= 254),
  phone             text not null check (char_length(phone) <= 20),
  institution       text not null check (char_length(institution) between 2 and 160),
  modules           text[] not null check (cardinality(modules) between 1 and 7),
  consent           boolean not null check (consent),
  extra             jsonb not null default '{}'::jsonb check (jsonb_typeof(extra) = 'object'),
  status            text not null default 'pending'
                    check (status in ('pending', 'confirmed', 'waitlisted', 'rejected', 'cancelled')),
  admin_notes       text check (char_length(admin_notes) <= 2000),
  client_token      uuid not null unique,
  ip_hash           text,
  user_agent        text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- One registration per email address (duplicate prevention).
create unique index if not exists registrations_email_uq on public.registrations (email);
create index if not exists registrations_modules_gin on public.registrations using gin (modules);
create index if not exists registrations_status_idx on public.registrations (status);
create index if not exists registrations_created_idx on public.registrations (created_at desc);

-- ---------------------------------------------------------------------
-- Student ambassador applications (replaces speakers/organisers section)
-- ---------------------------------------------------------------------
create table if not exists public.ambassador_applications (
  id               uuid primary key default gen_random_uuid(),
  application_code text not null unique,
  full_name        text not null check (char_length(full_name) between 2 and 120),
  email            text not null check (email = lower(email) and char_length(email) <= 254),
  phone            text not null check (char_length(phone) <= 20),
  institution      text not null check (char_length(institution) between 2 and 160),
  motivation       text not null check (char_length(motivation) between 30 and 1200),
  consent          boolean not null check (consent),
  extra            jsonb not null default '{}'::jsonb check (jsonb_typeof(extra) = 'object'),
  status           text not null default 'pending'
                   check (status in ('pending', 'shortlisted', 'accepted', 'rejected')),
  admin_notes      text check (char_length(admin_notes) <= 2000),
  client_token     uuid not null unique,
  ip_hash          text,
  user_agent       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index if not exists ambassador_email_uq on public.ambassador_applications (email);
create index if not exists ambassador_created_idx on public.ambassador_applications (created_at desc);

-- ---------------------------------------------------------------------
-- Audit log of status changes made by admins
-- ---------------------------------------------------------------------
create table if not exists public.status_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   uuid not null,
  old_status  text,
  new_status  text,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);
create index if not exists status_log_record_idx on public.status_log (record_id);

-- ---------------------------------------------------------------------
-- Spam / rate-limit bookkeeping (never readable by anyone via the API)
-- ---------------------------------------------------------------------
create table if not exists private.submission_throttle (
  id         bigint generated always as identity primary key,
  ip_hash    text not null,
  kind       text not null,
  created_at timestamptz not null default now()
);
create index if not exists throttle_lookup_idx on private.submission_throttle (ip_hash, kind, created_at);

-- ---------------------------------------------------------------------
-- Triggers: updated_at + status audit
-- ---------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function private.log_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.status_log (table_name, record_id, old_status, new_status, changed_by)
    values (tg_table_name, new.id, old.status, new.status, (select auth.uid()));
  end if;
  return new;
end $$;

drop trigger if exists registrations_updated_at on public.registrations;
create trigger registrations_updated_at before update on public.registrations
  for each row execute function private.set_updated_at();
drop trigger if exists registrations_status_log on public.registrations;
create trigger registrations_status_log after update of status on public.registrations
  for each row execute function private.log_status_change();

drop trigger if exists ambassador_updated_at on public.ambassador_applications;
create trigger ambassador_updated_at before update on public.ambassador_applications
  for each row execute function private.set_updated_at();
drop trigger if exists ambassador_status_log on public.ambassador_applications;
create trigger ambassador_status_log after update of status on public.ambassador_applications
  for each row execute function private.log_status_change();


-- #####################################################################
-- FILE: 20261208000002_security.sql
-- #####################################################################

-- =====================================================================
-- Epsilon 2026 — 002: Row Level Security, grants, admin check
-- Principle: deny by default, then allow the minimum.
-- =====================================================================

-- Lock the private schema away from API roles completely.
revoke all on schema private from public;
revoke all on all tables in schema private from public;
revoke all on all functions in schema private from public;
do $$ begin
  execute 'revoke all on schema private from anon, authenticated';
  execute 'revoke all on all tables in schema private from anon, authenticated';
end $$;

-- ---------------------------------------------------------------------
-- is_admin(): true only for users listed in public.admins.
-- SECURITY DEFINER so it can read admins without exposing that table.
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Enable RLS on every table exposed through the API
-- ---------------------------------------------------------------------
alter table public.modules                 enable row level security;
alter table public.admins                  enable row level security;
alter table public.registrations           enable row level security;
alter table public.ambassador_applications enable row level security;
alter table public.status_log              enable row level security;
alter table private.submission_throttle    enable row level security;

-- Start from zero privileges (Supabase grants a lot by default).
revoke all on public.modules, public.admins, public.registrations,
              public.ambassador_applications, public.status_log
  from anon, authenticated;

-- modules: anyone may read
grant select on public.modules to anon, authenticated;
drop policy if exists "modules are public" on public.modules;
create policy "modules are public" on public.modules
  for select to anon, authenticated using (true);

-- admins: a signed-in user may only see their OWN row (to know if they are
-- an admin). No insert/update/delete grants or policies exist, so nobody can
-- make themselves an admin through the API.
grant select on public.admins to authenticated;
drop policy if exists "admins read own row" on public.admins;
create policy "admins read own row" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- registrations: NO direct insert for anyone. Public submissions go through
-- public.submit_registration(). Only admins can read and change status/notes.
grant select on public.registrations to authenticated;
grant update (status, admin_notes) on public.registrations to authenticated;
drop policy if exists "admins read registrations" on public.registrations;
create policy "admins read registrations" on public.registrations
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "admins update registrations" on public.registrations;
create policy "admins update registrations" on public.registrations
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ambassador applications: same model
grant select on public.ambassador_applications to authenticated;
grant update (status, admin_notes) on public.ambassador_applications to authenticated;
drop policy if exists "admins read ambassadors" on public.ambassador_applications;
create policy "admins read ambassadors" on public.ambassador_applications
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "admins update ambassadors" on public.ambassador_applications;
create policy "admins update ambassadors" on public.ambassador_applications
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- status log: admins read only (rows are written by a trigger)
grant select on public.status_log to authenticated;
drop policy if exists "admins read status log" on public.status_log;
create policy "admins read status log" on public.status_log
  for select to authenticated using ((select public.is_admin()));


-- #####################################################################
-- FILE: 20261208000003_functions.sql
-- #####################################################################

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


-- #####################################################################
-- FILE: 20261209000004_hardening.sql
-- #####################################################################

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


-- #####################################################################
-- FILE: 20261210000005_public_submit.sql
-- #####################################################################

-- =====================================================================
-- 005  Forms WITHOUT a CAPTCHA (optional mode, chosen by the organisers)
-- ---------------------------------------------------------------------
-- Lets the website submit forms straight to the database, so the
-- `submit` Edge Function and Cloudflare Turnstile are NOT required.
--
-- Everything else stays enforced by the database:
--   strict validation, teams of 5-7, max 4 modules, true consents,
--   open/close + deadline, duplicate & retry protection, rate limiting.
--
-- The client IP for rate limiting is taken from headers set by Supabase's
-- own proxy (cf-connecting-ip, or the LAST x-forwarded-for entry), never
-- from anything inside the form, and never from the client-controlled
-- first x-forwarded-for entry.
--
-- To go back to CAPTCHA-only mode later, run:
--   revoke execute on function public.submit_registration_public(jsonb) from anon, authenticated;
--   revoke execute on function public.submit_ambassador_public(jsonb) from anon, authenticated;
-- Safe to run more than once. Does not touch any existing data.
-- =====================================================================

create or replace function private.request_ip()
returns text language plpgsql stable set search_path = '' as $$
declare
  h   jsonb;
  cf  text;
  xff text;
  arr text[];
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;
  cf := btrim(h->>'cf-connecting-ip');
  if cf ~ '^[0-9A-Fa-f:.]{2,64}$' then return cf; end if;
  xff := h->>'x-forwarded-for';
  if xff is null then return null; end if;
  arr := array_remove(string_to_array(regexp_replace(xff, '\s', '', 'g'), ','), '');
  if coalesce(array_length(arr, 1), 0) = 0 then return null; end if;
  return arr[array_length(arr, 1)];
end $$;

create or replace function public.submit_registration_public(payload jsonb)
returns jsonb language sql volatile security definer set search_path = '' as $$
  select public.submit_registration_v2(payload, private.request_ip());
$$;

create or replace function public.submit_ambassador_public(payload jsonb)
returns jsonb language sql volatile security definer set search_path = '' as $$
  select public.submit_ambassador_v2(payload, private.request_ip());
$$;

revoke all on function private.request_ip() from public;
revoke all on function public.submit_registration_public(jsonb) from public;
revoke all on function public.submit_ambassador_public(jsonb) from public;
grant execute on function public.submit_registration_public(jsonb) to anon, authenticated;
grant execute on function public.submit_ambassador_public(jsonb) to anon, authenticated;


-- #####################################################################
-- FILE: 20261210000006_team_leader_levels.sql
-- #####################################################################

-- =====================================================================
-- 006  Form wording + levels of study
-- ---------------------------------------------------------------------
--  * "Captain" is now called "Team leader" in every label.
--  * Levels of study: only O Level / Matric and A Level / Intermediate
--    ("Undergraduate" and "Other" are no longer accepted for NEW
--    submissions; existing rows are NOT changed or deleted).
-- Same JSON as src/config/form-rules.json (npm test checks they match).
-- Safe to run more than once.
-- =====================================================================
with doc as (select $form_rules$
{
  "version": "2026-12-10",
  "registration": {
    "fields": [
      { "name": "team_name", "label": "Team name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 60, "span": "full" },
      { "name": "full_name", "label": "Team leader's full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "captain_level", "label": "Team leader's level of study", "type": "select", "required": true, "span": "half",
        "options": [
          { "value": "o-level", "label": "O Level / Matric" },
          { "value": "a-level", "label": "A Level / Intermediate" }
        ] },
      { "name": "email", "label": "Team leader's email address", "type": "email", "required": true, "column": true, "maxLength": 254, "autoComplete": "email", "span": "half", "help": "One registration per team leader email address." },
      { "name": "phone", "label": "Team leader's phone number", "type": "tel", "required": true, "column": true, "minLength": 7, "maxLength": 20, "placeholder": "+92 300 1234567", "autoComplete": "tel", "span": "half" },
      { "name": "institution", "label": "School / college / university", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 160, "autoComplete": "organization", "span": "full" },
      { "name": "members", "label": "Other team members", "type": "members", "required": true, "column": true, "minItems": 4, "maxItems": 6, "span": "full",
        "help": "Teams have 5 to 7 people in total: the team leader plus 4 to 6 members. Individual entries are not accepted.",
        "itemFields": [
          { "name": "full_name", "label": "Full name", "type": "text", "required": true, "minLength": 2, "maxLength": 120 },
          { "name": "level", "label": "Level of study", "type": "select", "required": true,
            "options": [
              { "value": "o-level", "label": "O Level / Matric" },
              { "value": "a-level", "label": "A Level / Intermediate" }
            ] }
        ] },
      { "name": "modules", "label": "Modules", "type": "modules", "required": true, "column": true, "minItems": 1, "maxItems": 4, "span": "full", "help": "Choose 1 to 4 modules for your team." },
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
      { "name": "year", "label": "Level of study", "type": "select", "required": false, "span": "half",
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


-- #####################################################################
-- FILE: 20261210000007_epsilon_vii_registration.sql
-- #####################################################################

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


-- #####################################################################
-- FILE: 20261211000008_accounts_levels_sheets.sql
-- #####################################################################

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


-- #####################################################################
-- FILE: 20261211000009_grade_levels.sql
-- #####################################################################

-- =====================================================================
-- 009  Study levels: Grade 8 and Grade 9 (replace "Lower than O-Level")
-- ---------------------------------------------------------------------
--  * Team leader and member study level options are now:
--      Grade 8, Grade 9, O Level / Matric, A Level / Intermediate.
--  * New registrations can no longer choose "Lower than O-Level".
--  * Existing registrations are NOT changed: any already saved with
--    "below-o-level" keep that value, and the Google Sheets export still
--    shows it as "Lower than O-Level".
-- Additive and safe to run more than once. No RLS policy is changed.
-- =====================================================================

with doc as (select $form_rules$
{
  "version": "2026-12-11-v4",
  "registration": {
    "fields": [
      { "name": "team_name", "label": "Team name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 60, "span": "full" },
      { "name": "full_name", "label": "Team leader's full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "captain_level", "label": "Team leader's study level", "type": "select", "required": true, "span": "half", "placeholder": "Study Level",
        "options": [
          { "value": "grade-8", "label": "Grade 8" },
          { "value": "grade-9", "label": "Grade 9" },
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
              { "value": "grade-8", "label": "Grade 8" },
              { "value": "grade-9", "label": "Grade 9" },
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

-- Readable labels for the Sheets export, including retired values.
create or replace function private.level_label(p_value text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select o->>'label'
     from private.form_rules fr,
          jsonb_array_elements(fr.rules->'fields') f,
          jsonb_array_elements(f->'options') o
     where fr.form = 'registration' and f->>'name' = 'captain_level' and o->>'value' = p_value
     limit 1),
    case p_value when 'below-o-level' then 'Lower than O-Level' end,
    p_value);
$$;
revoke all on function private.level_label(text) from public;


-- #####################################################################
-- FILE: 20261213000010_pre_o_level.sql
-- #####################################################################

-- =====================================================================
-- 010  Study levels: "Pre O Level" replaces Grade 8 and Grade 9
-- ---------------------------------------------------------------------
--  * Team leader and member study level options are now:
--      Pre O Level, O Level / Matric, A Level / Intermediate.
--  * New registrations can no longer choose Grade 8 or Grade 9.
--  * Existing registrations are NOT changed: any already saved with
--    "grade-8", "grade-9" or "below-o-level" keep that value, and the
--    Google Sheets export still shows their readable label.
-- Additive and safe to run more than once. No RLS policy is changed.
-- =====================================================================

with doc as (select $form_rules$
{
  "version": "2026-12-13-v5",
  "registration": {
    "fields": [
      { "name": "team_name", "label": "Team name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 60, "span": "full" },
      { "name": "full_name", "label": "Team leader's full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "captain_level", "label": "Team leader's study level", "type": "select", "required": true, "span": "half", "placeholder": "Study Level",
        "options": [
          { "value": "pre-o-level", "label": "Pre O Level" },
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
              { "value": "pre-o-level", "label": "Pre O Level" },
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

-- Readable labels for the Sheets export, including retired values.
create or replace function private.level_label(p_value text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select o->>'label'
     from private.form_rules fr,
          jsonb_array_elements(fr.rules->'fields') f,
          jsonb_array_elements(f->'options') o
     where fr.form = 'registration' and f->>'name' = 'captain_level' and o->>'value' = p_value
     limit 1),
    case p_value
      when 'below-o-level' then 'Lower than O-Level'
      when 'grade-8' then 'Grade 8'
      when 'grade-9' then 'Grade 9'
    end,
    p_value);
$$;
revoke all on function private.level_label(text) from public;


-- #####################################################################
-- FILE: 20261213000011_team_size_modules.sql
-- #####################################################################

-- =====================================================================
-- 011  Team size 4-7 (team leader + 3 to 6 members); 1 to all 7 modules
-- ---------------------------------------------------------------------
--  * Teams now have 4 to 7 people including the team leader
--    (previously 5 to 7).
--  * A team can choose at least 1 module and up to all 7 (previously 4).
--  * The table constraints already allow 1-7 modules and these team
--    sizes, so only the form rules change. Existing registrations are
--    NOT changed. Study levels stay as in migration 010 (Pre O Level).
-- Additive and safe to run more than once. No RLS policy is changed.
-- =====================================================================

with doc as (select $form_rules$
{
  "version": "2026-12-13-v6",
  "registration": {
    "fields": [
      { "name": "team_name", "label": "Team name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 60, "span": "full" },
      { "name": "full_name", "label": "Team leader's full name", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 120, "autoComplete": "name", "span": "half" },
      { "name": "captain_level", "label": "Team leader's study level", "type": "select", "required": true, "span": "half", "placeholder": "Study Level",
        "options": [
          { "value": "pre-o-level", "label": "Pre O Level" },
          { "value": "o-level", "label": "O Level / Matric" },
          { "value": "a-level", "label": "A Level / Intermediate" }
        ] },
      { "name": "email", "label": "Team leader's email address", "type": "email", "required": true, "column": true, "maxLength": 254, "autoComplete": "email", "span": "half", "help": "Each email address can be registered only once — as a team leader or as a member." },
      { "name": "phone", "label": "Team leader's phone number", "type": "tel", "required": true, "column": true, "minLength": 7, "maxLength": 20, "placeholder": "+92 300 1234567", "autoComplete": "tel", "span": "half" },
      { "name": "institution", "label": "School / college", "type": "text", "required": true, "column": true, "minLength": 2, "maxLength": 160, "autoComplete": "organization", "span": "full" },
      { "name": "members", "label": "Other team members", "type": "members", "required": true, "column": true, "minItems": 3, "maxItems": 6, "span": "full",
        "help": "Teams have 4 to 7 people in total: the team leader plus 3 to 6 members. Individual entries are not accepted. Every member needs their own email address and contact number.",
        "itemFields": [
          { "name": "full_name", "label": "Full name", "type": "text", "required": true, "minLength": 2, "maxLength": 120 },
          { "name": "level", "label": "Study Level", "type": "select", "required": true, "placeholder": "Study Level",
            "options": [
              { "value": "pre-o-level", "label": "Pre O Level" },
              { "value": "o-level", "label": "O Level / Matric" },
              { "value": "a-level", "label": "A Level / Intermediate" }
            ] },
          { "name": "email", "label": "Email address", "type": "email", "required": true, "maxLength": 254, "placeholder": "Email address" },
          { "name": "phone", "label": "Contact number", "type": "tel", "required": true, "minLength": 7, "maxLength": 20, "placeholder": "Contact number" }
        ] },
      { "name": "modules", "label": "Modules", "type": "modules", "required": true, "column": true, "minItems": 1, "maxItems": 7, "span": "full", "help": "Select at least 1 module — you can enter up to all 7." },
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

-- Readable labels for the Sheets export, including retired values.
create or replace function private.level_label(p_value text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select o->>'label'
     from private.form_rules fr,
          jsonb_array_elements(fr.rules->'fields') f,
          jsonb_array_elements(f->'options') o
     where fr.form = 'registration' and f->>'name' = 'captain_level' and o->>'value' = p_value
     limit 1),
    case p_value
      when 'below-o-level' then 'Lower than O-Level'
      when 'grade-8' then 'Grade 8'
      when 'grade-9' then 'Grade 9'
    end,
    p_value);
$$;
revoke all on function private.level_label(text) from public;
