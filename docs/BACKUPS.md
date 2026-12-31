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

## Put a backup back
Most mistakes don't need a backup: the owner's **Sign-in safety > Undo a wipe** puts any shared area back to an earlier copy
(the last 15 saves, plus one a day for 14 days, plus anything a big removal replaced, kept 60 days).

For bigger trouble (a lost or wiped database), on a computer with Node 20+:
1. Open the backup (above), so you have the `db-backup` folder.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` in the terminal for this one session.
3. Look first, nothing changes: `node tools/restore-db.mjs ./db-backup --tables app_docs,store_facts,vendors`
4. Put back: add `--apply`. Add `--files` to upload the saved files again. Rows go back on top of what is live; live rows the
   backup doesn't have stay. Each shared area keeps its current copy in Undo first, so a restore can be undone too.
The change log, undo copies and connection tokens are never restored.

## How you know it's working
Each run is recorded in the database (`backup_runs`, supabase/safekeep.sql). The owner's Sign-in safety screen shows when the
last good backup was and turns into a warning if none ran in the last 36 hours.

## What is in it
Every table, plus every uploaded file (business papers, receipt photos, vendor feeds, social pictures) under `storage/`.
Connection tokens (Shopify, Facebook/Instagram/Pinterest, phone line) are left out on purpose: reconnect those instead.
