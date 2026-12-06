# Clean-up plan

The app was built fast, by many hands working in parallel. It works, it is tested, and its database is careful.
What it lacks is _one voice_: the same idea is written five ways, layout drifts from file to file, and a few
files grew large. This plan fixes that in small steps that never change what the app does.

**Ground rules**

- Every step is its own pull request, says "no behavior change", and passes every test.
- A step waits until no open pull request touches its files, so nobody's work collides.
- Bugs found along the way get their own pull request and test; they never hide inside a clean-up.

## What the audit found (December 6 2026)

|     | Finding                                                                                                                                                                                                        | Size                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| ✅  | **Every file already opens with a header** saying what it is for and who uses it.                                                                                                                              | 109 app scripts, 17 functions |
| ✅  | **The database follows its own rules**: all 37 SQL files are safe to re-run, every table has row level security, every `security definer` function pins its search path. Now enforced by `tools/lint-sql.mjs`. | 0 issues                      |
| ✅  | **Strong tests**: accessibility, every screen at every role level, SQL applied twice to a real Postgres.                                                                                                       | 30+ test files                |
| 🔧  | **Real mistakes found by ESLint**, fixed in the first pull request (below).                                                                                                                                    | 6                             |
| 🧹  | **No formatter.** Lines run to 300+ characters; 4,981 lines are over 160.                                                                                                                                      | whole app                     |
| 🧹  | **Helpers copied instead of shared**: a local `today()` in 18 files; "is this a manager?" written 6 different ways in 33 files; about 10 different money formatters (`$1,234` vs `$1234.00`).                  | ~60 files                     |
| 🧹  | **A hand-copied SQL bundle**: `supabase/go-live.sql` (4,097 lines) is a hand-made copy of 22 part files, while `go-live-everything.sql` is properly built by a script. Copies drift.                           | 1 file                        |
| 🧹  | **Large files** that mix data and screen code: `sitcom-episodes.js` (1,179 lines), `listorder.js` (724), `shifts.js` (688), `catalog.js` (671).                                                                | 4 files                       |
| 🧹  | **Older data stored as JSON documents** (`app_docs`) rather than typed tables, against the data rule. Store facts already moved.                                                                               | ~40 areas                     |
| 🧹  | 22 names defined and never used.                                                                                                                                                                               | 22                            |
| 🧹  | Small leftovers: `inventory.js` still calls itself an "example module"; the README's "Coming next" lists things already built; no `.gitignore` for `node_modules/`.                                            |                               |

## Step 1: foundation (this pull request)

- `STYLE.md`, `docs/ARCHITECTURE.md` (a start-here tour), `THANKS.md`, `humans.txt`.
- Checkers: ESLint, Prettier, the SQL house-rules checker, in a new `code-style.yml` workflow (a new file, so it
  collides with no open pull request).
- The real mistakes ESLint found, each a no-behavior-change fix:
  1. `app/why-data.js`: the "trends" screen's why line was written twice; the first copy was dead
     (JavaScript keeps the last). Removed the dead one.
  2. `app/lib/fixrules.js` and `supabase/functions/product-fix/index.ts`: a "cost equals price" warning for
     Faire items could never show, because the rule above it catches every Faire item first. Removed the
     unreachable line. **If that warning is wanted, it needs the rules reordered: a behavior change for
     its own pull request.**
  3. `tests/compare-test.js`: the "why line" check looked for a name that doesn't exist (`SSWhyData`), so it
     always passed. It now checks the real one (`SSWhy.screens.compare`), and passes for real.
  4. Invisible characters typed straight into 12 search patterns (zero-width spaces, byte-order marks) are now
     written as visible codes (`\ufeff`), so a reader can see what the pattern removes.
  5. `shopify-sync`: two `a ? x++ : y++` lines rewritten as plain `if / else`.
  6. Unneeded escapes and `[, x]` array holes rewritten the plain way.

## Step 2: format what no open pull request touches (done, same pull request, separate commits)

- Removed the 14 unused names in files nobody else is editing (8 remain, in files open pull requests touch).
- Prettier over 108 files nobody else is editing: 55 screen files, `app/lib/`, 18 server-function files, 5 tools,
  25 tests. Layout only, in one commit listed in `.git-blame-ignore-revs`, so `git blame` skips it.

## Step 3: done early (no open pull request touches these)

- **`go-live.sql` is built from its 22 parts** by `tools/build-go-live.sh`, like `go-live-everything.sql`. It had
  been pasted together by hand; the SQL is identical, only separator comments changed. CI checks it stays current.
- **Server-function tests fail loudly**: they accept either quote style and stop with a clear message if the
  function gains an import the test has no stand-in for.
- **`npm test`** finds and runs every `tests/*-test.js` (32 files) and prints a summary; `npm test -- bills`
  runs just one. `npm run test:sql` runs the database check.

## Step 4: after the open pull requests merge (79 to 90)

In this order, smallest risk first:

1. **Format the rest**: `shell.js`, `sync.js`, `sw.js`, the `*-data.js` files. Then delete
   `.prettierignore`'s list: every file is formatted.
2. **One helper kit** in `shell.js`: `A.today()`, `A.daysBetween()`, `A.money()` / `A.moneyWhole()`,
   `A.atLeast('manager')`, `A.isOwner()`. Replace the local copies file by file.
   The six "is this a manager?" versions differ slightly (some also check the signed-in role, some only the
   "View as" switch). The database is the real lock either way, and `shell.js` already keeps "View as" at or
   below the signed-in level, so the screens agree in practice; the helper makes that one line of code.
3. **`site-check.yml` uses `npm test`** instead of naming 30 tests, and builds both SQL bundles with one script.
4. **`product-fix/index.ts` imports the rules** instead of holding a pasted copy of `app/lib/fixrules.js`
   (via `supabase/functions/_shared/`), then joins the formatter. It is the one server function left out.
5. **Split the four large files** into data (`*-data.js`) and screen code (each needs a script tag in
   `index.html` and a line in `sw.js`, which every open pull request edits).
6. Small leftovers: `.gitignore` with `node_modules/` (PR 82 adds the file), README "Coming next",
   `inventory.js` header, the 8 unused names left in files open pull requests touch.

## Step 5: the data rule, one area at a time (each its own feature-sized pull request)

Move the busiest `app_docs` areas into typed tables, the way store facts moved: special orders, customer
notes, vendors' ordering details, then the rest. Each move keeps a one-time migration on the first manager's
device, exactly like `facts.js` does, so no store loses a record.
This is the biggest step and the one that matters most for "set it up once, reused everywhere". It changes
how data is stored, so each area gets the owner's OK first.

## Later, maybe

- **Supabase migrations folder** (`supabase/migrations/NNN_name.sql`) instead of the one-paste bundle, once
  the database is set up from GitHub automatically (PR 79 starts this).
- **Types from the database** for the server functions (`supabase gen types`), so `any` disappears.
