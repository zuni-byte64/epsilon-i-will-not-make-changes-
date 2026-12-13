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
