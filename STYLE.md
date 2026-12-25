# House style

How code is written here, so that every file reads as if one careful person wrote it.
The checks in `.github/workflows/code-style.yml` enforce what a machine can; the rest is on us.

Run every check locally with `npm install` once, then `npm run lint`.

## The three rules that matter most

1. **Behavior first, then beauty.** A clean-up pull request changes layout or names, never what the app does.
   If you find a bug while tidying, fix it in its own pull request with its own test.
2. **Typed data, deterministic code.** Store facts in typed tables and fields that every screen reuses
   (`supabase/facts.sql`, `app/facts.js`). AI may help a person _fill in_ a field; it never decides where data
   lives or how it is reused.
3. **Say why, not what.** A comment explains the reason a line exists: the law, the owner's rule, the bug it
   prevents. The code already says what it does.

## Files and layout

| Where                        | What lives there                                                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `app/<screen>.js`            | One screen or feature. Plain browser script, one IIFE, no build step.                                                        |
| `app/<screen>-data.js`       | That screen's fixed content (lessons, rules, lists). Data only, no DOM.                                                      |
| `app/lib/`                   | Small shared pieces with no screen of their own (barcodes, password check, ripple sliders).                                  |
| `supabase/<area>.sql`        | One database area. Safe to run twice.                                                                                        |
| `supabase/go-live*.sql`      | **Built** bundles. Never edit by hand: change the part, then `bash tools/build-go-live.sh && bash tools/build-one-paste.sh`. |
| `supabase/functions/<name>/` | One server function (Deno, TypeScript).                                                                                      |
| `tests/<feature>-test.js`    | One feature's checks. SQL checks live in `tests/sql/`.                                                                       |
| `tools/`                     | Scripts people run by hand or CI runs (builders, linters, backups).                                                          |

New file names are lowercase with dashes: `special-orders.js`, not `specialOrders.js` or `specord.js`.
Older short names (`custmem.js`, `allin.js`) stay: renaming them would break history and saved links.
`docs/ARCHITECTURE.md` maps each one to what it does.

## JavaScript

- **Formatting is Prettier's job** (`.prettierrc.json`: 120 columns, single quotes). Don't hand-align.
  Files join the formatter a few at a time; `.prettierignore` lists which are done.
- **Every file opens with a header comment**: what the screen is for, who uses it, and any owner rule it follows.
- **Each module starts the same way:**

  ```js
  (function () {
    const A = window.SSApp;
    if (!A) return;
    const { h, head, toast } = A;
    // ...
    window.SSThing = { publicPart };
  })();
  ```

- **Names:** `camelCase` for values and functions, `UPPER_CASE` for fixed tables of data (`const KIND = {...}`),
  `SSName` for what a module shares on `window`. Spell words out (`vendorName`, not `vn`) except in tiny
  arrow functions where the meaning is obvious (`rows.map(r => r.id)`).
- **Build the page with `h()`**, never `innerHTML` with anything a person typed. `h()` also blocks
  `javascript:` links.
- **Use the shared helpers** on `SSApp` (`isoDay`, `addDays`, `money`, `fmtDate`, `uid`) instead of writing
  a local copy. If a helper is missing, add it to `app/shell.js` once.
- **Errors people see are plain words.** Run server and network errors through `A.plain()` / `A.errToast()`.
- **No dead code.** Don't leave commented-out code or unreachable branches; git remembers.

## TypeScript (server functions)

- Double quotes here (the Deno convention, and what `deno fmt` would do); single quotes in the app.
- One `index.ts` per function. Shared logic goes in a sibling `.js` file that tests can import
  (see `phone-line/persona.js`).
- Secrets come from `Deno.env.get()`, never from code or the request.
- Check who is calling before doing anything: the signed-in person's role, or the webhook's signature.
- Prefer real types at the edges over `any`. `any` is allowed for now; new code should not add more.

## SQL

`node tools/lint-sql.mjs` checks the first four of these on every pull request.

1. **Safe to run twice:** `create table if not exists`, `create or replace function`, and
   `drop policy if exists x on t;` right before each `create policy x on t`.
2. **Locked by default:** every table gets `alter table t enable row level security;` and explicit policies.
3. **`security definer` functions pin their path:** `set search_path = public` (or `pg_catalog, public`).
4. **Every file opens with a comment** saying what it adds and who can see it.
5. **Lowercase keywords, `snake_case` names.** Tables are plural nouns (`store_spaces`), functions are
   `area_verb` (`fact_set`, `space_save`).
6. **Money is `numeric`, times are `timestamptz`, days are `date`.** Never store money as `float` or `real`.
7. **One area per file.** When a part changes, rebuild the bundles: `bash tools/build-go-live.sh && bash tools/build-one-paste.sh`.

## Tests

- Every feature has a `tests/<feature>-test.js`. `npm test` finds and runs it; no list to update.
- A test checks something that could actually fail. `ok(x || true)` is not a test.
- Tests use made-up data only. Never commit a real customer, staff member or key.

## Commits and pull requests

- Changed a file in `app/`? Last step before the push, and again after a merge: `node tools/stamp-release.mjs`. It raises the
  release number and stamps the files, so phones open the app from their own copy and still get every new release.
- One idea per pull request. Clean-up pull requests say "no behavior change" and prove it with green tests.
- Commit messages: a short line in the present tense ("Format the server functions"), then why, if it isn't obvious.
