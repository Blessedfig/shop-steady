# Where the store's data lives, and how it is kept safe (Dec 6 2026)

Short answer: the records are **not** scattered. There is one source of truth, the Supabase database (project
"shop-steady"), plus its file storage. Everything else is either a copy (devices, backups) or a key that unlocks it.
Nothing online is unhackable; the goal is that a likely problem (a lost phone, a mistake, a stolen password) can't
quietly cost you the records.

## The map

| Where | What | Protected by |
|---|---|---|
| Supabase database, `app_docs` | ~40 shared areas as JSON: schedule + clock punches, notes, pay, payroll, expenses, HR files, customer memory, checklists... | Row Level Security: only people on the team list; private areas (pay, HR, money, customer memory) only managers + owner; payroll owner only; Front desk sees no costs or other people's hours. Saves go through `save_doc()` only. Staff can't wipe an area or edit finished punches. Undo copies of every save. |
| Supabase database, typed tables | Store facts, rooms, routines, books and loans, vendors, orders, catalog, rewards, Shopify copies, receipts | Same Row Level Security, per table and per level. Deletes only where the owner (or a manager for vendors) may. |
| Supabase Storage | Business papers (EIN letter, resale cert...), receipt photos, vendor feeds, social pictures | Private buckets; business papers owner only. |
| Each phone/tablet/computer | A copy of what that login may see (so the app works offline) | Staff phones never receive private areas. Taken off at sign-out, when another person signs in, when the app opens after the login was signed out or removed from the team, and (private areas) when someone moves to a lower level. Lost phone? Lock or erase it. |
| Supabase Edge Function secrets | AI key, Shopify app secret, Stripe/Twilio keys | Server side only, never in the app or the repo. |
| `shopify_conn`, `social_accounts`, `phone_settings` | Shopify / Facebook / phone tokens | No web login can read them, not even the owner; only server functions. Left out of backups on purpose. |
| GitHub (public repo) | The app's code | No keys in it. |
| Shopify, Faire, email | Sales, products, wholesale, mail | Their own logins; the app only holds copies or tokens. |

## What this change adds (supabase/safekeep.sql + app)
1. **Change log**: who changed which area, login, level, store fact, paper, vendor, connection, and when. Never the contents. Owner reads it on Sign-in safety > Recent changes. Nobody can edit or remove it from the app.
2. **Delete guards**: shared areas, undo copies and the log can't be deleted; core tables can't be emptied, even with the server key, unless done on purpose in the SQL Editor.
3. **Longer undo**: last 15 copies + one a day for 14 days + anything a big removal replaced (60 days) + the first copy of each day and each person's last one for 60 days (up to 25 MB an area), and the last copy someone else made is never dropped for space. Owner puts an area back on Sign-in safety > Undo a wipe.
4. **Backups that cover files and report in**: nightly job now copies uploaded files too, records each run, and the owner screen warns when backups stop. `tools/restore-db.mjs` puts a backup back (look-only by default).
5. **Device copy wiped** on sign-out (after sending what was waiting) and before a different person signs in on the same device.

## Good habits for any store
- Set up the nightly backup (docs/BACKUPS.md), and look at the owner screen now and then to see that it reported in.
- Use two-step sign-in in the app and on the accounts behind it (email, code, database).
- Lost a phone or tablet? Use "Sign out other devices". Give the store tablet its own Front desk login.
- A mistake can be undone: Sign-in safety > Undo a wipe.
- Keys live only in Supabase and GitHub secrets. Change one if it ever appears anywhere else.
- The access rules are tested on every change (tests/sql-apply.sh).

## Dec 8 2026: end-to-end test before real use (tests/data-safety/)
Tested signed in against a local copy of the live database, two devices at once, plus a Front desk login.
Found and fixed (this PR, on top of the safekeep change above):
1. **A Front desk login could not sync at all.** The database's masking read the team list as one flat list, but the
   app keeps one per location, so every staff read failed; staff entries never left the device. (secure.sql)
2. **A save that failed on bad wifi waited for the next edit** (or a tab switch) instead of trying again. Now it
   retries by itself, and every 30 seconds.
3. **Reloading with no connection signed the person out** and locked them out until the wifi was back. Now the same
   person opens their copy offline and it syncs when the connection returns.
4. **Sign-out right after an edit** left it unsent; the next person on a shared tablet could have it wiped. Now
   sign-out sends first, and a different person signing in keeps the last person's unsent changes aside.
5. **Expense list could drop an entry** when two devices added at once and one older entry had no id. Lists now merge
   record by record either way.
6. **Photos were only on the phone that took them** (receipts, damage claims, checklist proof). Now also in the shared
   copy (app_photos), sent later if taken offline.
7. **Guide ticks, "What will sell" likes, How you compare numbers and the What am I missing? answers** stayed on one
   device. Now shared (compare/checkup manager-and-owner only).
8. One area the database turned down stopped every other area from saving; now the rest still go.
Still device-only on purpose: lesson progress, display preferences, an unfinished stock count or shelf photo count.
