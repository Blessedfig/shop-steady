# Backups of the store's records

Supabase's free plan keeps no backups, so a GitHub job copies every table each night (`.github/workflows/nightly-backup.yml`).
The copy is locked with your passphrase before it leaves the job, because this repository is public.

## Set it up once (about 5 minutes)
1. GitHub > this repository > Settings > Secrets and variables > Actions > New repository secret. Add:
   - `SUPABASE_URL`: your project URL (Supabase > Project settings > API).
   - `SUPABASE_SERVICE_KEY`: the **service_role** key from the same page. It never appears in the app.
   - `BACKUP_PASSPHRASE`: a long passphrase. Save it in your password manager. Without it a backup can't be opened.
   - Optional `FIG_BACKUP_TOKEN`: a fine-grained token with write access to Blessedfig/fig-backup, for a second copy there (keeps the last 60 nights).
2. Actions > Nightly backup > Run workflow, to make the first one now.

## Open a backup
1. Actions > Nightly backup > pick a night > download the file under Artifacts (or take it from fig-backup/db).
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
