# Epsilon VII — Complete Setup Guide

From nothing to a live website where teams register, every registration is
stored in Supabase, you can see them in an admin dashboard, and each one is
copied automatically into a Google Sheet.

Time needed: about 1–2 hours the first time. Do the parts in order.

| Part | What you do | Where |
| ---- | ----------- | ----- |
| 1 | Create the Supabase project (the database) | supabase.com |
| 2 | Create the tables and security rules (one SQL file) | Supabase → SQL Editor |
| 3 | Set up sign-in (email + Google) | Supabase → Authentication |
| 4 | Make yourself an admin | Supabase |
| 5 | Put the website online | GitHub + Vercel |
| 6 | Connect your own domain (optional) | Vercel + your domain company |
| 7 | Tell Supabase your website address | Supabase → Authentication |
| 8 | Copy every registration into Google Sheets | Google Sheets → Apps Script |
| 9 | Test everything with one real registration | Your website |
| 10 | How to see registrations every day | Dashboard / Sheet / Supabase |

> **Golden rule about keys.** Supabase gives you two keys.
> * **anon / publishable key** — public. It goes into the website (Vercel) and
>   the Google Sheet script. Safe because the database security rules protect the data.
> * **service_role / secret key** — private. **Never** put it in the website,
>   in Vercel, in the Google Sheet, in a chat or in an email. This project never needs it.

---

## Part 1 — Create the Supabase project

1. Go to **https://supabase.com** → **Start your project** → sign in (GitHub or email).
2. Click **New project**.
   * **Organization:** your own (create one if asked, e.g. "STEM Society").
   * **Project name:** `epsilon-vii`
   * **Database password:** click **Generate a password** and save it in a
     password manager. (You rarely need it, but keep it.)
   * **Region:** the one closest to Pakistan, e.g. **South Asia (Mumbai)** or
     **Southeast Asia (Singapore)**.
   * Plan: **Free** is fine to start.
3. Click **Create new project** and wait 1–2 minutes.
4. Open **Project Settings (gear icon) → API** (in newer dashboards: **Project
   Settings → Data API** for the URL and **API Keys** for the key) and note down:
   * **Project URL** — looks like `https://abcd1234efgh.supabase.co`
     (only this — nothing after `.co`, no `/rest/v1/`)
   * **anon public** key (or **publishable** key) — a long text.

   You will paste these two values in Part 5 and Part 8.

---

## Part 2 — Create the tables and security rules

This creates the `registrations` table, the safe submit function, the
one-registration-per-email rule, accounts, the admin system and the Google
Sheets export.

**Where are the files?** Unzip `epsilon-2026-source.zip` and open the folder
`epsilon-2026` → `supabase`. (They are **not** in `epsilon-website.zip` —
that one is only the website.)

**Easiest way — one file (new, empty project):**

1. Open `supabase/ALL-IN-ONE-SETUP.sql` in a text editor (Notepad, VS Code).
   It contains all 11 files below, in the right order.
2. Supabase → left menu **SQL Editor** → **New query**.
3. Select all the text in the file (Ctrl+A), copy (Ctrl+C), paste it into the
   SQL Editor (Ctrl+V), and click **Run**. Wait for **"Success. No rows returned"**
   (it can take 10–20 seconds). If Supabase asks you to confirm because the
   query contains destructive operations, click **Run this query** / **Confirm**
   — the file only replaces its own functions and policies; it deletes no data.
4. Running it a second time is safe.

**Already ran the all-in-one file before?** Then you only need to run the two
newest files, in this order (same way: open, copy, paste into a new query, Run):

1. `supabase/migrations/20261213000010_pre_o_level.sql` (Pre O Level)
2. `supabase/migrations/20261213000011_team_size_modules.sql` (teams of 4–7, up to all 7 modules)

Both are safe to run again if you are not sure whether you already ran them,
and neither deletes any registrations. Run them **before** you upload the new
website: until 011 has run, the database still refuses teams of 4 and more than 4 modules.

**Or — the 11 files one at a time** (use this if you already ran some of them):

1. Supabase → left menu **SQL Editor** → **New query**.
2. Open the folder `supabase/migrations/`. Run the files
   **one at a time, in this exact order**. For each file: open it in a text
   editor, select all, copy, paste into the SQL Editor,
   click **Run**, and wait for **"Success. No rows returned"**.

   | # | File |
   | - | ---- |
   | 1 | `20261208000001_schema.sql` |
   | 2 | `20261208000002_security.sql` |
   | 3 | `20261208000003_functions.sql` |
   | 4 | `20261209000004_hardening.sql` |
   | 5 | `20261210000005_public_submit.sql` |
   | 6 | `20261210000006_team_leader_levels.sql` |
   | 7 | `20261210000007_epsilon_vii_registration.sql` |
   | 8 | `20261211000008_accounts_levels_sheets.sql` |
   | 9 | `20261211000009_grade_levels.sql` |
   | 10 | `20261213000010_pre_o_level.sql` |
   | 11 | `20261213000011_team_size_modules.sql` |

   Click **New query** (or clear the editor) before each file.

**Check:** left menu **Table Editor** → you should see **registrations** (empty)
   and **admins** (empty).

If a file shows a red error, stop and send a screenshot of it — do not run
the next file. Never delete or re-edit a file that has already run.

---

## Part 3 — Set up sign-in (accounts)

Teams must create an account before they can register.

### 3a. Email + password
1. Supabase → **Authentication → Sign In / Providers** (older: **Providers**) → **Email**.
2. Make sure **Enable Email provider** is ON and **Confirm email** is ON.
3. Click **Save**.

### 3b. Real email sending (strongly recommended before launch)
Supabase's built-in email can only send a few emails per hour — fine for
testing, not for real registrations.
1. Create a free account with an email service such as **Resend**, **Brevo**
   or use your organisation's Gmail/Google Workspace SMTP.
2. Supabase → **Authentication → Emails → SMTP Settings** → **Enable custom SMTP**,
   fill in the host, port, username and password that service gives you, and a
   sender like `Epsilon VII <no-reply@yourdomain.com>`.
3. Optional: **Authentication → Emails → Templates → Confirm signup** — change
   the subject to e.g. "Confirm your Epsilon VII account".

### 3c. "Sign up with Google" (optional but recommended)
1. Go to **https://console.cloud.google.com** → create a project ("Epsilon VII").
2. **APIs & Services → OAuth consent screen** → External → fill in app name
   "Epsilon VII", support email, and your website address → Save.
   Then click **Publish app** (otherwise only test users can sign in).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** →
   type **Web application**.
   * **Authorised redirect URIs:** add
     `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
     (copy the exact value shown on the Supabase Google provider page).
   * Click **Create** and copy the **Client ID** and **Client secret**.
4. Supabase → **Authentication → Sign In / Providers → Google** → Enable →
   paste Client ID and Client secret → **Save**.

The Google client secret stays only in Supabase. Nothing about it goes into the website.

### 3d. Two-step verification for admins
Supabase → **Authentication → Multi-Factor** (or **Auth → MFA**) → make sure
**TOTP (Authenticator app)** is **enabled**. The admin dashboard requires it.

---

## Part 4 — Make yourself an admin

Only admins can see registrations in the dashboard.

1. Supabase → **Authentication → Users → Add user → Create new user**.
   Enter your email and a strong password, tick **Auto Confirm User**, click **Create**.
2. **SQL Editor → New query** → paste the contents of
   `supabase/admin/create_first_admin.sql`.
3. Replace `YOUR-ADMIN-EMAIL@example.com` with the email from step 1.
4. Click **Run**. The last query should show one row with your email.

Repeat steps 1–4 for every person who should see registrations.

---

## Part 5 — Put the website online (GitHub + Vercel)

This is the recommended way: Vercel builds the site from the source code and
adds the security headers in `vercel.json`.

### 5a. Upload the source to GitHub
1. Create a free account at **https://github.com**.
2. Click **+ → New repository** → name `epsilon-vii` → **Private** → **Create repository**.
3. On the new repository page click **uploading an existing file**.
4. Unzip `epsilon-2026-source.zip` on your computer. Open the `epsilon-2026`
   folder, select **everything inside it** (folders `src`, `public`,
   `supabase`, … and files `package.json`, `vercel.json`, …) and drag it into
   the GitHub upload page.
   *Do not upload any `.env` file with real keys.*
5. Click **Commit changes**.

### 5b. Deploy on Vercel
1. Go to **https://vercel.com** → **Sign up with GitHub**.
2. **Add New… → Project** → find `epsilon-vii` → **Import**.
3. Vercel detects **Vite** automatically. Leave Build Command `npm run build`
   and Output Directory `dist` as they are.
4. Open **Environment Variables** and add:

   | Name | Value |
   | ---- | ----- |
   | `VITE_SUPABASE_URL` | your Project URL from Part 1 |
   | `VITE_SUPABASE_ANON_KEY` | your **anon / publishable** key from Part 1 |

   Leave `VITE_TURNSTILE_SITE_KEY` out (the optional CAPTCHA is not used).
5. Click **Deploy** and wait 1–2 minutes.
6. You get an address like **`https://epsilon-vii.vercel.app`**. Open it — the
   site should load.

If you change the environment variables later, go to **Deployments → ⋯ →
Redeploy** so the change takes effect.

### Alternative: the ready-made website folder
`epsilon-website.zip` is a pre-built site. Unzip it, open `config.js`, fill in
`supabaseUrl` and `supabaseAnonKey`, and upload the folder to any static host
(e.g. Netlify → **Add new site → Deploy manually** → drag the folder). With
this option the page addresses look like `https://your-site/#/register`.
The GitHub + Vercel way above is preferred.

---

## Part 6 — Connect your own domain (optional)

Skip this if `epsilon-vii.vercel.app` is fine.

1. Buy a domain (e.g. `epsilonvii.com`) from any registrar — Namecheap,
   GoDaddy, Cloudflare, PKNIC for `.pk`, etc.
2. Vercel → your project → **Settings → Domains** → type your domain → **Add**.
   Add both `epsilonvii.com` and `www.epsilonvii.com` (Vercel offers to redirect one to the other).
3. Vercel now shows the DNS records to create. They are usually:

   | Type | Name / Host | Value |
   | ---- | ----------- | ----- |
   | `A` | `@` | `76.76.21.21` |
   | `CNAME` | `www` | `cname.vercel-dns.com` |

   **Always use the exact values Vercel shows on that page** — they can differ per project.
4. At your registrar → **DNS settings / Manage DNS** → add those records and
   delete any old `A` record for `@` or `CNAME` for `www` that points elsewhere.
5. Wait 5 minutes to a few hours. Vercel's Domains page turns green
   (**Valid Configuration**) and issues the HTTPS certificate automatically.

A subdomain works the same way, e.g. `epsilon.yourschool.edu.pk` → add it in
Vercel, then create the `CNAME` record Vercel shows at whoever manages that domain.

---

## Part 7 — Tell Supabase your website address

Without this, sign-up confirmation links and Google sign-in send people to the wrong place.

Supabase → **Authentication → URL Configuration**:

1. **Site URL:** your main address, e.g. `https://epsilonvii.com`
   (or `https://epsilon-vii.vercel.app` if you have no domain).
2. **Redirect URLs → Add URL** — add each address the site is opened from, ending in `/login`:
   * `https://epsilon-vii.vercel.app/login`
   * `https://epsilonvii.com/login`
   * `https://www.epsilonvii.com/login`
   * If you use the ready-made website folder instead (Part 5 alternative): add
     the site address with a trailing slash, e.g. `https://your-site.netlify.app/`
3. Click **Save**.

Whenever you add a new domain later, add its `/login` address here too.

---

## Part 8 — Copy every registration into Google Sheets automatically

How it works: teams register on **your website** (not on a Google Form). A small
script inside your Google Sheet checks the database every minute and adds each
new registration as a new row. No secret key is placed in the website.

1. **Create the export token.** Supabase → **SQL Editor → New query** → run:

   ```sql
   select private.new_sheet_export_token();
   ```

   Copy the 64-character result and keep it safe — it is shown only once.
   (If you lose it, run the line again; the old token stops working.)
2. **Create the Sheet.** Go to **https://sheets.google.com** → **Blank
   spreadsheet** → name it "Epsilon VII Registrations".
   (You can also use the spreadsheet linked to an existing Google Form — the
   script writes to its own tab.)
3. In the Sheet: **Extensions → Apps Script**.
4. Delete everything in `Code.gs`. Open `integrations/google-sheets/Code.gs`
   from the source zip, copy all of it, paste it in, and click **Save** (disk icon).
5. Click the **gear icon (Project Settings)** → scroll to **Script Properties**
   → **Add script property** three times:

   | Property | Value |
   | -------- | ----- |
   | `SUPABASE_URL` | your Project URL, e.g. `https://abcd1234efgh.supabase.co` |
   | `SUPABASE_ANON_KEY` | the **anon / publishable** key (same as in Vercel) |
   | `EXPORT_TOKEN` | the token from step 1 |

   Click **Save script properties**.
6. Go back to the **Editor** (`< >` icon). In the function dropdown at the top
   choose **`setup`** → click **Run**.
7. Google asks for permission → choose your account → **Advanced → Go to
   (project) (unsafe)** → **Allow**. (This warning appears for every personal
   script; it only grants access to this spreadsheet and to send requests to Supabase.)
8. Back in the Sheet you now have two new tabs:
   * **Website Registrations** — one row per team: registration ID, time, team
     name, leader, every member (name, study level, email, phone), modules,
     notes, account email.
   * **Sync Status** — time of the last check and **OK** or an error message.

From now on, every new registration appears in the Sheet within 1–2 minutes.
Nothing has to stay open — Google runs the script on its own.

**Share the Sheet carefully:** it contains students' emails and phone numbers.
Share it only with organisers who need it (Share → add their emails as Viewer).

If **Sync Status** shows an error, the message says what to fix (wrong URL,
wrong key, or the token was replaced).

---

## Part 9 — Test with one real registration

1. Open your website → **Register Now**.
2. Click **Create account**, enter a name, email and password → you get a
   "check your email" message.
3. Open the email → click the confirmation link → you land back on the site.
4. Sign in → fill in the team form (4–7 people including the leader, 1–7 modules) → **Submit**.
5. You see a registration ID like **`EPS27-ABC123`**.
6. Check it arrived in all three places:
   * Supabase → **Table Editor → registrations** → one new row.
   * Your admin dashboard (Part 10) → the team appears.
   * Google Sheet → **Website Registrations** tab → new row within 1–2 minutes.
7. Also test **Sign up with Google** once, on a phone as well as a computer.

Afterwards, mark the test entry in the admin dashboard (change its status and
add a note such as "test"), or use **Anonymise** there to erase its personal
details. Don't edit the tables by hand.

---

## Part 10 — How to see registrations every day

You have three views of the same data:

1. **Admin dashboard (best for daily work)**
   Open `https://YOUR-SITE/admin` (folder version: `https://YOUR-SITE/#/admin`).
   Sign in with your admin account. The first time, scan the QR code with an
   authenticator app (Google Authenticator, Microsoft Authenticator…), then
   enter the 6-digit code; afterwards you enter a code at each sign-in.
   You can search, filter by module/status, open each team's full details,
   change its status and add notes, see statistics, and click
   **Export CSV** to download everything for Excel.
2. **Google Sheet** — updates automatically; good for sharing with organisers.
3. **Supabase → Table Editor → registrations** — the raw database. Look, but
   make changes through the admin dashboard.

---

## Quick checklist

- [ ] Supabase project created; Project URL and anon key noted
- [ ] `ALL-IN-ONE-SETUP.sql` (or the 11 migration files in order) run with no errors
- [ ] Email confirm ON; custom SMTP set up
- [ ] Google sign-in set up (optional) and OAuth app published
- [ ] Admin user created and added with `create_first_admin.sql`
- [ ] Site deployed on Vercel with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
- [ ] Domain connected and showing **Valid Configuration** (optional)
- [ ] Supabase Site URL and Redirect URLs (`…/login`) set
- [ ] Google Sheet script set up, Sync Status shows **OK**
- [ ] One full test registration seen in dashboard, Supabase and Sheet

## Still to fill in before launch
* Payment details on the registration page (method, account, instructions).
* Confirm the FAQ answers marked "to be confirmed".
* Which edition the race-car photo is from (Previous Editions).

## Troubleshooting

| Problem | Fix |
| ------- | --- |
| "Supabase is not configured" or the forms cannot reach the server | Check the two Vercel environment variables (or `config.js` for the folder version), then **Redeploy**. |
| Confirmation email never arrives | Check spam; set up custom SMTP (Part 3b). |
| After clicking the email link: "redirect not allowed" or lands on wrong site | Add your `…/login` address in Part 7. |
| Google sign-in error `redirect_uri_mismatch` | The Google Cloud redirect URI must be exactly the Supabase callback URL (Part 3c). |
| Google sign-in only works for some people | Publish the OAuth consent screen (Part 3c step 2). |
| "Invalid path specified in request URL" | The Supabase URL has something extra after `.supabase.co` (e.g. `/rest/v1/`). It must be only `https://YOUR-REF.supabase.co`. The current website fixes this automatically, but correct the value in Vercel / `config.js` too and **Redeploy**. |
| The form refuses an email that is "already registered" | Each person can be in only one team. Use another email, or contact the organisers. |
| Admin dashboard says not an admin | Run `create_first_admin.sql` with that exact email (Part 4). |
| Sheet not updating | Look at the **Sync Status** tab; re-check the 3 Script Properties; run `setup` again. |
