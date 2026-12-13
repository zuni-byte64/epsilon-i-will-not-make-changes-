# Accounts (sign up / sign in) — Supabase setup

Team registration now needs an account. The database enforces this too
(migration 008), so the form cannot be submitted without signing in.

## 1. Run the migration
Supabase → SQL Editor → paste `supabase/migrations/20261211000008_accounts_levels_sheets.sql` → Run.

## 2. Website addresses (Authentication → URL Configuration)
* **Site URL:** your website address, e.g. `https://epsilon-vii.vercel.app`
* **Redirect URLs:** add every address the site is opened from:
  * Vercel / normal build: `https://YOUR-SITE/login`
  * Website folder (Live Server): `http://127.0.0.1:5500/` and `http://localhost:5500/`
    (add `index.html` too if you open `…/index.html`)

Sign-in does not work when `index.html` is opened by double-clicking (file://):
browsers block sign-in redirects there. Use Live Server or the hosted site.

## 3. Email + password (Authentication → Providers → Email)
* Leave **Email** enabled and **Confirm email** ON (recommended): new users
  must click the link in the email before they can register.
* Optional: Authentication → Policies (or Providers → Email) → minimum
  password length **8**. The website already asks for 8+ characters with a letter and a number.
* Supabase's built-in email sender is limited to a few emails per hour.
  For real use, set up SMTP under Authentication → Emails → SMTP Settings.

## 4. Google sign-in (Authentication → Providers → Google)
1. Google Cloud Console → APIs & Services → Credentials → Create credentials →
   OAuth client ID → **Web application**.
2. **Authorised redirect URI:** `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
   (shown on the Supabase Google provider page).
3. Copy the **Client ID** and **Client secret** into Supabase → Providers → Google → Enable → Save.
4. In Google Cloud → OAuth consent screen, add your app name and publish it
   (in "Testing" mode only listed test users can sign in).

The Google client secret stays in Supabase; nothing goes into `config.js`.

## Security notes
* Passwords are handled only by Supabase Auth and stored as bcrypt hashes.
* Ordinary accounts cannot read any registration; the admin dashboard still
  needs an admin account with two-step verification.
