# Backups of the store's records

Supabase's free plan keeps no backups, so a GitHub job copies every table each night and locks the copy with your passphrase.

**The job runs in a private repository of its own, never in this one.** This repository has been public, and on a public
repository anyone signed in to GitHub can download what a job saves. The copy in this repository
(`.github/workflows/nightly-backup.yml`) refuses to run while the repository is public.

## Set it up once (about 5 minutes)
1. Make a **private** repository (for example `store-backup`) with three files from here, in the same places:
   `.github/workflows/nightly-backup.yml`, `tools/backup-db.mjs` and `tools/restore-db.mjs`.
2. In that private repository: Settings > Secrets and variables > Actions > New repository secret. Add:
   - `SUPABASE_URL`: your project URL (Supabase > Project settings > API).
   - `SUPABASE_SERVICE_KEY`: the **service_role** key from the same page. It never appears in the app.
   - `BACKUP_PASSPHRASE`: a long passphrase. Save it in your password manager. Without it a backup can't be opened.
3. Actions > Nightly backup > Run workflow, to make the first one now. Then check that a file is listed under Artifacts.

## Open a backup
You need a computer with Node 20 or newer (nodejs.org). Windows, Mac and Linux all work the same way.

1. **Get the tools.** In the private repository: Code > Download ZIP. Open the zip. You now have a folder with `tools` in it.
2. **Get the backup.** In the private repository: Actions > Nightly backup > pick a night > download the file under Artifacts.
   It comes as a zip. Open it and put the file inside (`stube-db-YYYY-MM-DD.tar.gz.enc`) next to the `tools` folder.
3. Open a terminal in that folder and type:
   `node tools/restore-db.mjs --unlock stube-db-YYYY-MM-DD.tar.gz.enc`
   It asks for the passphrase and makes a folder named `db-backup`.
4. In it is one `.json` file per table. `app_docs.json` holds the app's shared areas (schedule, checklists, notes, team, money
   records). Uploaded files are under `storage`. Delete the folder when you are done: it is not locked any more.

"It would not open" means the passphrase is not the right one, or the download was cut short. Without this tool, on a Mac or
Linux: `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in <file> -out backup.tar.gz`, then `tar -xzf backup.tar.gz`.
There, a wrong passphrase shows as "bad decrypt".

A file with **PARTIAL** in its name is from a night when something could not be copied. Use the night before if you can.
`_summary.json` inside says what is missing.

## Put a backup back
Most mistakes don't need a backup: the owner's **Sign-in safety > Undo a wipe** puts any shared area back to an earlier copy
(the last 15 saves, plus one a day for 14 days, plus anything a big removal replaced, kept 60 days).

For bigger trouble (a lost or wiped database):

1. **Phones and tablets first.** Ask everyone to turn off Wi-Fi and data, or close the app and leave it closed. A device
   keeps its own copy of the shared records, and it may be newer than the backup. Once it connects, it takes the restored
   copy instead (only changes it never got to send are added on top). If one has newer work you need, open the app on it
   while it is still offline and write that down.
2. **Get the database ready.** The files are in the app's own repository, in the `supabase` folder.
   - The same Supabase project, just wiped or damaged: run `go-live-everything.sql` in the SQL Editor.
   - A new project: in the SQL Editor run these files, in this order: `setup.sql`, `sync.sql`, `private-areas.sql`,
     `staff-safety.sql`, `ask.sql`, `morning-run.sql`, `go-live-everything.sql`.
3. **Open the backup** (above).
4. **Look first.** Nothing changes: `node tools/restore-db.mjs ./db-backup --all`
   It asks for the address and the service_role key of the database to fill (Supabase > Project settings > API).
   Check the address it shows, the counts, and who would get their access back.
5. **Put it back:** `node tools/restore-db.mjs ./db-backup --all --apply`
   It reads every file first and stops if one is damaged. Then it shows what the database already holds and asks you to type
   its address. A new project holds only a few rows from its setup. **If you see thousands of rows, stop: that is a
   working store.** The backup's older rows would take the place of newer ones.
   It ends with "Done. Put back 5,011 of 5,011 rows and 135 of 135 files." If it says "NOT everything is back", it lists
   what is missing and why. Fix what you can and run it again: running it twice does no harm. After a PARTIAL backup it
   always ends this way, because something was never in it.
6. **Check the team list.** Anyone who was on the team that night is back on it. Remove whoever has left since.
7. **On a new project, switch these on again.** Until then no mail is read, Shopify does not update, and no texts or alerts
   go out, and nothing on the screen says why.
   - **The app:** put the new address and public key in `app/config.js`.
   - **The server functions:** in the app's repository, Settings > Secrets and variables > Actions, change
     `SUPABASE_PROJECT_REF` to the new project's id. Then Actions > Go live > Run workflow.
   - **Their keys:** Supabase > Edge Functions > Secrets. The old project's list shows the names. If it is gone: `APP_URL`,
     `ALLOWED_ORIGIN`, `ANTHROPIC_API_KEY`, and the ones you use that start with `ZOHO_`, `GMAIL_`, `SHOPIFY_`, `TWILIO_`,
     `PHONE_`, `STRIPE_`, plus `RESEND_API_KEY` and `ORDER_FROM`. Get each from its own service.
   - **Who calls in:** Twilio and Stripe (deposits too) still call the old address. Put in the new one (steps in
     docs/PHONE-LINE.md). Shopify has it in the redirect address of the store's Shopify app; change it, then connect again.
   - **Sign-ins:** they are not in a backup. In Supabase > Authentication, set the site address, turn off open sign-ups, and
     set your email sender and the 6-digit code email as in the old project. Then under Users, invite the owner with the same
     email as before. The owner invites the others under Team logins. Rewards members don't have to do anything.
   - **The nightly backup:** in the private repository, change `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`.
8. **Set up again by hand:** door codes, the phone line settings, and the connections to Shopify, social pages and AI apps.
9. **Check the timers.** In the SQL Editor: `select url from project_home;` shows this project's own address (the restore
   fills it in). About half an hour later, Email watch should show new mail.
10. Now everyone can go back online, and you can add what you wrote down. Then run the nightly backup once by hand.

Just one part: `--tables receipts,vendors` (commas, no spaces) in place of `--all` puts back only those tables, and `--files`
only the files. With neither, only the shared areas (`app_docs`) go back.

Good to know:
- Rows go back on top of what is live. A live row with the same key is replaced by the older one, and live rows the backup
  doesn't have stay. Each shared area keeps its current copy in Undo first. So do a full restore before anyone starts new
  work in the database.
- Texts and automatic Shopify changes that were still waiting that night go back as not sent, so nothing old goes out.
- The change log, undo copies, backup record and connection tokens are never put back.
- To run it without a keyboard, set `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` and `BACKUP_PASSPHRASE`, and add
  `--into=<project>.supabase.co`. It has to be exactly the address in `SUPABASE_URL`.

## How you know it's working
Each run is recorded in the database (`backup_runs`, supabase/safekeep.sql). The owner's Sign-in safety screen shows when the
last good backup was, says so when the newest one didn't work, and turns into a warning if none ran in the last 36 hours.
A run that missed a table or a file counts as one that didn't work: the job ends red and GitHub emails you.

## What is in it
Every table, plus every uploaded file (business papers, receipt photos, vendor feeds, social pictures) under `storage/`.
Left out on purpose:
- Connection tokens (Shopify, Facebook/Instagram/Pinterest, phone line with its settings): reconnect those instead.
- Door codes. Keep them somewhere safe of your own; **Download everything** leaves them out too.
- Sign-ins and passwords. Supabase keeps those, not the store's tables.
- Counters the app keeps for itself, such as how much AI was used today.

**Changed these tools?** The private repository has its own copy. Copy the same three files there again, or its backups and
restores keep working the old way.
