-- =====================================================================
-- Make ONE existing Supabase Auth user an administrator.
--
-- 1. Supabase Dashboard -> Authentication -> Users -> "Add user"
--    -> "Create new user", enter your email + a strong password,
--    tick "Auto Confirm User".
-- 2. Supabase Dashboard -> SQL Editor -> New query, paste this file,
--    replace the email below with YOUR email, then click "Run".
--
-- The SQL editor runs as the database owner, which is the only place
-- where rows can be added to public.admins. The website cannot do this.
-- =====================================================================
insert into public.admins (user_id, note)
select id, 'first admin'
from auth.users
where email = lower('YOUR-ADMIN-EMAIL@example.com')
on conflict (user_id) do nothing
returning user_id;

-- Check it worked (should return 1 row with your email):
select u.email, a.created_at
from public.admins a join auth.users u on u.id = a.user_id;

-- To REMOVE an admin later:
-- delete from public.admins where user_id = (select id from auth.users where email = 'someone@example.com');
