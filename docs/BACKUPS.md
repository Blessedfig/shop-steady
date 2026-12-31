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
1. In the private repository: Actions > Nightly backup > pick a night > download the file under Artifacts.
2. On a computer: `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in stube-db-YYYY-MM-DD.tar.gz.enc -out backup.tar.gz` (it asks for the passphrase), then `tar -xzf backup.tar.gz`.
3. You get one `.json` file per table. `app_docs.json` holds the app's shared areas (schedule, checklists, notes, team, money records).

A file with **PARTIAL** in its name is from a night when something could not be copied. Use the night before if you can.
`_summary.json` inside says what is missing.

## Put a backup back
Most mistakes don't need a backup: the owner's **Sign-in safety > Undo a wipe** puts any shared area back to an earlier copy
(the last 15 saves, plus one a day for 14 days, plus anything a big removal replaced, kept 60 days).

For bigger trouble (a lost or wiped database), on a computer with Node 20+:

1. **Phones and tablets first.** Ask everyone to turn off Wi-Fi and data, or close the app and leave it closed. A device
   keeps its own copy of the shared records, and it may be newer than the backup. Once it connects, it takes the restored
   copy instead (only changes it never got to send are added on top). If one has newer work you need, open the app on it
   while it is still offline and write that down.
2. **Get the database ready.**
   - The same Supabase project, just wiped or damaged: run `supabase/go-live-everything.sql` in the SQL Editor.
   - A new project: in the SQL Editor run these files from `supabase/`, in this order: `setup.sql`, `sync.sql`,
     `private-areas.sql`, `staff-safety.sql`, `ask.sql`, `morning-run.sql`, `go-live-everything.sql`.
3. **Open the backup** (above), so you have the `db-backup` folder. Keep it next to the `tools` folder.
4. In the terminal, for this one session, set the address and the service_role key of the database to fill:
   `export SUPABASE_URL=https://<project>.supabase.co` and `export SUPABASE_SERVICE_KEY=<key>`
5. **Look first.** Nothing changes: `node tools/restore-db.mjs ./db-backup --all`
   Check the address it shows, the counts, and who would get their access back.
6. **Put it back:** `node tools/restore-db.mjs ./db-backup --all --apply`
   It ends with "Done. Put back 5,011 of 5,011 rows and 135 of 135 files." If it says "NOT everything is back", it lists
   what was refused and why. Fix that and run it again: running it twice does no harm.
7. **Check the team list.** Anyone who was on the team that night is back on it. Remove whoever has left since.
8. **On a new project only:**
   - Point the app at it: the address and public key in `app/config.js`.
   - Sign-ins are not in a backup. In Supabase > Authentication > Users, invite the owner with the same email as before. The
     owner signs in and invites the others under Team logins. Rewards members don't have to do anything.
   - Put the server functions live and add their secrets again (`tools/deploy-functions.sh`).
9. **Set up again by hand:** door codes, the phone line settings, and the connections to Shopify, social pages and AI apps.
10. Now everyone can go back online, and you can add what you wrote down. Then run the nightly backup once by hand.

Just one part: `--tables receipts,vendors` in place of `--all` puts back only those tables, and `--files` only the files.
With neither, only the shared areas (`app_docs`) go back.

Good to know:
- Rows go back on top of what is live. A live row with the same key is replaced by the older one, and live rows the backup
  doesn't have stay. Each shared area keeps its current copy in Undo first. So do a full restore before anyone starts new
  work in the database.
- Texts and automatic Shopify changes that were still waiting that night go back as not sent, so nothing old goes out.
- The change log, undo copies, backup record and connection tokens are never put back.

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

**Changed these tools?** The private repository has its own copy. Copy the same three files there again.
