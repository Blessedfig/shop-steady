# Data-safety tests (Dec 8 2026)

Signed-in tests of "does every entry reach the shared database, and stay there", against a local Postgres loaded
exactly like the live Supabase (base files + `supabase/go-live-everything.sql`). No live data is touched.

- `db.sh [repo]` starts a fresh local Postgres on 127.0.0.1:54330 (needs root + Postgres 16 server binaries) with an
  owner, a manager and a Front desk login.
- `bridge.js` stands in for Supabase in the browser: REST (PostgREST subset), RPC, auth, storage. Every request runs
  as the signed-in person, so Row Level Security and the app's SQL rules apply as they do live.
- `engine-test.js`: two devices (computer + store tablet). Save, reload, other device, both adding at once, records
  without ids, failed save retried by itself, reload with no connection, sign-out right after an edit, offline
  sign-out, a different person on the same tablet.
- `staff-test.js`: Front desk on a phone and the owner on a computer at once: masking, clock in/out (offline too),
  costs and other people's hours survive staff saves.
- `gift-test.js`: a gift card on two front desk devices (one of them offline) and a manager: names, a card used twice, a
  manager's PIN. Needs a fresh database each run.
- `photos-test.js`: a photo taken offline reaches the shared copy and shows on another device.
- `every-form-test.js`: fills in and submits every form on every screen, then reports where each entry ended up
  (`WHO=staff@test.local` for Front desk; `ONLY=compare,guides` for some screens).

Run: `npm i pg` somewhere and set `PG_MODULE=/that/node_modules/pg`, then `bash tests/data-safety/db.sh && node tests/data-safety/engine-test.js`.
