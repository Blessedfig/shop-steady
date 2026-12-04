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

## What is not in it
Connection tokens (Shopify, Facebook/Instagram/Pinterest, phone line) are left out on purpose: reconnect those instead.
Uploaded files (receipt photos, records) live in Supabase Storage and are not copied yet.
