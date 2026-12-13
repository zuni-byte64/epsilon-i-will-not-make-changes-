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
