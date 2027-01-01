# How Downtown Stube is built

_Pull up a chair._ This is the tour for anyone reading the code for the first time: a new developer, a reviewer,
or an AI handed the repository. Fifteen minutes here saves an afternoon of grepping.

## The short version

Downtown Stube is a **no-build web app**. The browser loads plain JavaScript files in order; there is no bundler,
no framework and no `node_modules` at run time. Data lives in **Supabase** (Postgres with row level security), and
the few jobs that need a secret key run as **Supabase Edge Functions** (Deno + TypeScript).

```
 phone / tablet / computer                    Supabase
┌───────────────────────────────┐          ┌──────────────────────────────────┐
│ app/index.html                │  sign-in │ Auth (password, email code, 2FA) │
│  ├─ shell.js   router, h(),   │◀────────▶│                                  │
│  │             roles, sign-in │          │ Postgres + row level security    │
│  ├─ sync.js    shared records │◀────────▶│  ├─ app_docs     shared areas    │
│  ├─ facts.js   typed facts    │◀────────▶│  ├─ store_facts  typed facts     │
│  └─ ~70 screens, a file each  │          │  └─ catalog, orders, rewards ... │
│ sw.js  works offline          │          │                                  │
└───────────────┬───────────────┘          │ Edge Functions (secret keys)     │
                │ HTTPS                    │  shopify-sync, ask, mailbox,     │
                └─────────────────────────▶│  product-fix, phone-line ...     │
                                           └───────────────┬──────────────────┘
                                                           ▼
                                          Shopify · Faire · Stripe · email · AI
```

Without `app/config.js` values, the app runs in **demo mode**: made-up sample data (`app/data.js`) kept in the
browser only. That is what the public test link shows.

## Start here: five files, in this order

1. **`app/index.html`**: the script tags at the bottom _are_ the load order. Each file adds itself to the app.
2. **`app/shell.js`**: the core. `h()` builds the page safely (it never puts typed text into HTML), the hash
   router (`#/orders`) picks a screen, `register()` lets each module add screens, and role tiers
   (staff → lead → manager → owner) decide who sees what. Everything shared hangs off `window.SSApp`.
3. **`app/bills.js`**: a typical screen, short and self-contained. Read its header comment, then its
   `A.register({...})` call at the bottom. Every screen follows that shape.
4. **`app/sync.js`**: how records reach every device. Each area (`shifts`, `notes`, `voice`...) is one
   row in `app_docs`; two devices that change the same area are merged record by record.
   With no connection: shared areas and store facts wait on the device by themselves, and a change that goes straight to a
   table (books, papers, vendors) goes through `app/outbox.js`, which also keeps the last answer read and has the one card
   for what can't work offline (`A.offCard`). Money, orders, messages and logins are never queued: they say they did not go.
   `app/page-sw.js` does the same for the quick note and rewards pages.
5. **`app/facts.js`** with **`supabase/facts.sql`**: the newer, stricter pattern. Each fact about the store
   (hours, rooms, margin target) has one typed home, and every screen reads it through `A.facts`. New
   features should build on this, not on free-form documents.

Then pick any screen from the map below. Each file opens with a comment saying what it is for and who uses it.

## Who can see what

Two locks, on purpose:

- **The real lock is the database.** Row level security in `supabase/*.sql` decides what each signed-in person
  can read or write. Private areas (pay, HR, costs, cash) never leave the server for staff phones
  (`supabase/private-areas.sql`, list in `sync.js`).
- **The app hides what you can't use**, and explains why instead of showing a dead button (`A.needLevel`,
  `A.whyCard`). This is courtesy, not security.

## The data rule

The owner's standing rule (December 2026): _facts go into typed tables and fields that features reuse
automatically; AI may help a person fill a field in, but storage and reuse are plain, deterministic code._
`store_facts`, `catalog_*` and the rewards tables follow it. Older areas still live as JSON documents in
`app_docs`; `docs/CLEANUP-PLAN.md` moves them over one at a time.

## Map of the code

The app's screens are grouped the way people find them, in five areas (`app/areas.js`).

| Area                         | Files                                                                                                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Front desk** (first level) | `frontdesk.js`, `till.js`, `jot.js`, `wantbook.js`, `counter.js` + `counter-data.js`                                                                                                                                         |
| **Today**                    | `areas.js`, `handoff.js`, `inbox.js`, `notify.js`, `calendar.js`, `plancal.js` + `plancost.js` (master calendar), `quests.js`, `june.js` (the helper who texts you)                                                          |
| **Money**                    | `weekly.js`, `cashflow.js`, `bills.js`, `books.js`, `yearend.js`, `taxlog.js`, `payroll.js`, `ripple.js` + `lib/ripple.js`, `compare.js`, `opportunities.js`, `decide.js`                                                    |
| **People**                   | `shifts.js`, `people.js`, `hr.js`, `hiretrust.js`, `training.js`, `skills.js`, `voice.js`, `meetings.js`, `independence.js`                                                                                                  |
| **Stock**                    | `inventory.js`, `catalog.js`, `orders.js`, `receive.js`, `allin.js`, `keepstock.js`, `reorder.js`, `listorder.js`, `count.js`, `shelf.js`, `trends.js`, `fix.js` + `lib/fixrules.js`, `shopify.js`, `checkout.js`, `scan.js` |
| **Grow**                     | `social.js`, `events.js`, `rewards.js` (staff side) + `rewards.html`/`rewards-app.js` (customer app), `phone.js`, `custmem.js` ("Who's this?")                                                                               |
| **Settings and setup**       | `setup.js`, `start.js`, `facts.js`, `space.js`, `bizinfo.js`, `papers.js`, `access.js`, `safety.js`, `records.js`, `mailwatch.js`, `trial.js`                                                                                |
| **Hand-over and learning**   | `takeover.js`, `ramp.js`, `guides.js`, `basics.js`, `learnkit.js`, `knowhow.js`, `why.js`, `backing.js`, `stories.js`, `sitcom.js`, `credits.js`                                                                             |

**Short names, decoded:** `custmem` = customer memory, `allin` = "are my orders all in?", `listorder` = order a
customer's list, `wantbook` = order one book for a customer, `keepstock` = keep-in-stock targets, `jot` = quick
note, `opps` = opportunities (grants, loans), `cues` = body-language lessons, `knowhow` = teach your store.

**`*-data.js` files** hold fixed content (lessons, rules, evidence) and no page code, so writers can change words
without touching logic. `credits-data.js` is generated by `tools/credits/build.py`.

## The database

- One file per area in `supabase/`. Every file is **safe to run twice** and turns on row level security for
  every table it creates (checked by `tools/lint-sql.mjs`).
- Base files (live since November): `setup`, `sync`, `private-areas`, `staff-safety`, `ask`, `morning-run`.
- Everything after that is bundled into **`go-live-everything.sql`**, built by `tools/build-one-paste.sh`, so the
  owner pastes one file. Its first part, `go-live.sql`, is itself built by `tools/build-go-live.sh`. Never edit a
  bundle by hand.
- `tests/sql-apply.sh` applies every file twice to a throwaway Postgres in CI, then runs the privacy checks in
  `tests/sql/`.

## Server functions

`supabase/functions/<name>/index.ts`, deployed by `.github/workflows/go-live.yml`. Each opens with a
comment naming what it does and who may call it. The ones with a timer (Shopify sync, product fixer, mailbox,
phone line) are scheduled by `pg_cron` from the SQL files.

## Checks that run on every change

Locally: `npm install` once, then `npm run lint` (style) and `npm test` (every feature test and every screen).
To run one test by hand, load the guard that keeps its browser away from the real store:
`node --require ./tests/wait-again.js tests/<feature>-test.js` (`npm test -- <feature>` does it for you).

| Workflow           | What it proves                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `code-style.yml`   | ESLint (real mistakes), Prettier (layout, for files that have joined), SQL house rules                                 |
| `site-check.yml`   | Syntax, feature tests, SQL applies twice, WCAG 2.2 AA accessibility, every screen at every level on phone and computer |
| `publish.yml`      | Publishes only the website and the app (`tools/build-site.sh`), once Settings > Pages > Source is GitHub Actions       |
| `guides-check.yml` | The how-to guides' outside links still work                                                                            |
| `android-test.yml` | The Android wrapper builds                                                                                             |

In a private repository checks cost money, so `site-check.yml` then runs a short `quick` job on each change. Run everything on
the branch before a release: Actions > Site check > Run workflow.

## Where to go next

- `STYLE.md`: how code here is written.
- `docs/CLEANUP-PLAN.md`: what is being tidied, in what order, and why.
- `docs/TUTORIAL-DESIGN.md`: the guided-learning design, which is the heart of the product.
- `THANKS.md`: the people whose work this stands on.
