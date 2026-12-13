# Google Sheets: copy every website registration into a Google Sheet

Every registration saved on the website is copied automatically into a Google
Sheet, about a minute after it is submitted. The website form stays exactly as
it is; Google Forms is not used to collect the data.

Security: no Google or database secret is put in the website. A small Google
Apps Script inside your Sheet reads new registrations with a secret **export
token**. The database stores only a hash of that token, and only this script
knows the token itself.

## One-time setup (about 10 minutes)

1. **Database:** run migration `20261211000008_accounts_levels_sheets.sql` in
   the Supabase SQL Editor, if you have not already.
2. **Create the export token:** in the SQL Editor run

   ```sql
   select private.new_sheet_export_token();
   ```

   Copy the 64-character result. It is shown only once. If you lose it, run
   the line again; the old token then stops working.
3. **Sheet:** open the Google Sheet you want to use (a new one, or the
   spreadsheet linked to your Google Form) → **Extensions → Apps Script**.
4. Delete any code in `Code.gs`, paste in the contents of `Code.gs` from this
   folder, and click **Save**.
5. **Project Settings** (gear icon) → **Script Properties** → add:

   | Property            | Value                                                                |
   | ------------------- | -------------------------------------------------------------------- |
   | `SUPABASE_URL`      | your project URL, e.g. `https://abcd1234.supabase.co`                |
   | `SUPABASE_ANON_KEY` | the public anon / publishable key (the same one as in `config.js`)   |
   | `EXPORT_TOKEN`      | the token from step 2                                                |

   Never use the `service_role` / secret key here.
6. Back in the editor, choose the function **`setup`** and click **Run**.
   Approve the permissions Google asks for. `setup` copies all existing
   registrations and starts a timer that runs `syncRegistrations` every minute.

## What you get

* **Website Registrations** tab: one row per team, with the registration ID,
  submission time, team, leader, every member (name, study level, email
  and phone), modules, notes and the account that
  submitted it. No fee totals are written.
* **Sync Status** tab: the time of the last sync, and OK or the error message.

## Good to know

* **No duplicates:** each registration is marked as copied only after it is in
  the sheet, and the script also skips IDs already in the sheet.
* **Delay:** Google runs the timer about once a minute, so a new registration
  appears within one to two minutes.
* **Status changes** you make later in the admin dashboard are not copied
  again. The admin dashboard and database remain the source of truth.
* **Deleted / anonymised registrations** are not exported. Rows already copied
  to the sheet stay there, so delete them by hand if someone asks for their
  data to be removed.
* **Google Form responses tab:** rows are written to a separate tab. Google
  does not allow other programs to add responses to a Form's own responses tab.
