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
