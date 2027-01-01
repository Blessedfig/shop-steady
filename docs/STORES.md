# Many stores, one app

Each store has its own database: its own Supabase project, with its own people, records, files, timers and keys. The app
is one set of files. A store code tells a device which database to open.

## Why separate databases and not a store id on every row
Checked Dec 22 2026: 68 tables, 174 database functions that run with full rights, many one-row settings tables,
and 12 server functions using the full-access key, all written for one store. Adding a store id means changing all of
them and every open pull request, and one missed line would show one store's payroll or customers to another. With a
database each, that mistake can't happen, one store can be restored, moved or deleted alone, and the home store's live
database keeps its design. The cost is about $10 a month per store for the smallest paid size, plus $25 a month for the
Supabase Pro plan, which includes $10 of compute and daily backups kept 7 days (supabase.com/pricing, Dec 22 2026).
Worth another look at around 50 to 100 stores.

## How it works
- `app/config.js` is the home store (The Blessed Fig Tree). A device with no store code opens it, as before.
- `app/stores/<code>.json` holds a store's code, address and public key. Never a name, an email or a secret.
- `app/store.html` asks for the code. Links with `?store=code` go through it. A device already in use never switches without a tap.
- `app/stores.js` points the app at the store and keeps everything saved in the browser under that store's name.
  The demo (`?demo`) has its own names the same way, so it never touches a real store's copy on the device.
- A tab keeps the store it opened with, so switching the device in one tab doesn't change another that is open.
- `app/lib/linkask.js`: a link that holds a sign-in asks first, unless that person asked for the email on this device.
- The timers read their address from the table `project_home` through `fn_url()`. Before, every timer had the home store's address typed in.

## Set up a store
    export SUPABASE_ACCESS_TOKEN=...  SMTP_HOST=... SMTP_PORT=... SMTP_USER=... SMTP_PASS=... SMTP_FROM=...
    node tools/new-store.mjs --code maple-42 --name "Maple Street Books" --owner owner@store.com --org <org slug>
That only says what it would do. Add `--apply` to do it (this adds a paid project), `--functions` to put the server
functions live and `--invite` to email the owner. Then commit the three new files in `app/stores/`. If it stops halfway,
run it again with the `--ref` it prints. Run it on a private computer, not in a GitHub workflow: this repo's logs are public.

## Updates
Every merge to main that touches `supabase/` runs the Go live workflow (`.github/workflows/go-live.yml`). It updates the
home store's database and server functions first, then every store in `app/stores/`, one at a time, and stops at the first
database problem. By hand: `node tools/update-stores.mjs` lists the other stores and `--apply` updates their databases.

## The home store's live database
The first merge adds `project_home`, copies the address from the Shopify timer already there, and points the timers at it.
No records are touched. To check: `select url from project_home;` shows the project's own address. Turn the nightly backup
on first (`docs/BACKUPS.md`), because the merge changes the live database by itself.

## Not done yet
- The Shopify POS buttons and the page inside Shopify admin still call the home store's `pos-api`. Before other stores can
  use them, one address has to look up which store is asking and pass the call on. The same goes for Shopify's sign-in
  address and its three privacy webhooks.
- The browser helper (`extension/`) starts out pointed at the home store.
- `tools/backup-db.mjs` copies the home store only. Other stores have Supabase's daily backups; a second copy elsewhere is not set up.
- `new-store.mjs` has run only against stand-ins, never against Supabase itself. The first real run should be a test store.

## Tests
`tests/new-store-test.mjs` (two stores on throwaway databases) and `tests/stores-test.js` (one device, several stores). Both run on every pull request.
