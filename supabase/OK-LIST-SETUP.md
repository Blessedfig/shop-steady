# Waiting for your OK: setup (one time)

Claude does the legwork overnight and a person taps OK before anything reaches orders, expenses or Shopify.
Decided Dec 20 2026 after the AI council (8 AIs); Christian said "ok" to building it.

| Nightly job | Cost | What OK does | Who decides |
|---|---|---|---|
| 📦 Boxes that have likely arrived (sent order, shipping notice 3+ days old, not checked in) | free, plain SQL | opens Check in | shift lead and up |
| 🧺 Reorder draft per vendor (sold in 30 days, 1 or less left, not on order) | free, plain SQL | adds the lines to the vendor's draft order (`add_to_order`); Undo while it's a draft | manager and up |
| 🧾 Expense drafts from receipt emails (`order_mail`) | Claude Haiku 5.5, ~$0.0003 an email, inside the cap | the app adds it to Expenses; Undo removes it | manager and up |
| ✉️ Answers to supplier emails (`vendor_mail`, kind `reply`, not done) | plain rules free (`app/okdrafts.js`); Claude Haiku only when no rule fits, inside the cap | opens the answer in the person's own email (`mailto:`); nothing here sends | manager and up |
| 📣 One title a week to tell people about (4+ on the shelf, 2+ sold in 90 days, 40%+ after cost, not suggested in 8 weeks) | free, plain SQL | makes a social post draft with the ad budget and the extra sales it needs; nothing here spends | manager and up |
| 🔧 Shopify fixes | the product fixer that already runs hourly | `approve_fixes` (owner) / `dismiss_fixes` | manager and up |

## Steps
1. Run `supabase/go-live-everything.sql` again (or merge with the go-live workflow secrets set). It adds
   `okay.sql`: `ok_items`, `ok_log`, `ai_spend`, `ok_settings`, `ok_seen`, and two timers:
   `ok-free-checks` (07:10 UTC, 1:10 AM Central) and `claude-nightly` (07:15 UTC).
2. Deploy `supabase/functions/claude-nightly` with Verify JWT **off** (the go-live workflow does this). It checks the
   timer's `x-sync-key` or the owner's sign-in itself.
3. `ANTHROPIC_API_KEY` must be in the function secrets (already there for mailbox/doc-import). Optional `OK_MODEL`.
4. In the app: Today > Waiting for your OK > Owner: AI limit and nightly jobs. Set the limit (up to the plan amount, $15), tap
   "Run tonight's checks now".

## Rules it keeps
- Drafts only. No sends, orders, payments, refunds, tax settings or hiring. Every step is in `ok_log`.
- Email text is data: quoted, fixed JSON answer, every field re-checked in `receipt.mjs` (amount, date, category).
- Email answers: a request for money details, a sign-in or changed bank details is never answered, only flagged. Claude's
  words are dropped if they hold a link, a long number or a promise to pay (`cleanReply`). A pasted email isn't kept.
- After editing `app/okdrafts.js`, run `node tools/build-shared.js` so the nightly function uses the same rules.
- Stops at the monthly cap (`ai_spend` vs `ok_settings.cap_usd`) and says so in the log.
- Respects the store's AI help switch (`ai_help_mode`) when that is installed: No AI = no emails read.

## Claude is included in the plan (Dec 20 2026)

Stores never bring their own Claude key. Every AI feature (Ask, reading photos and papers, note tidying, the page
helper, records sorting, old-book research, the phone line, the store-email reader and these nightly drafts) uses the
one `ANTHROPIC_API_KEY` secret and goes through `supabase/functions/_shared/aimeter.mjs`:

- Before each call it holds the most that call could cost (`ai_reserve()`, `ai-budget.sql`), so many calls at once can't
  run past the month. Nothing left: no call goes out and the function answers `ai-cap`; the app remembers that for the
  month and every screen uses its by-hand way (the same one "No AI" uses).
- A login below store manager can use a quarter of the month (`ai_person_share()`); past that it gets `ai-share`, and
  everyone else carries on.
- After each call the hold becomes the real cost in `ai_spend`: model, tokens, web searches and dollars, and the login.
- `ok_settings.plan_usd` is what the store's plan pays for each month (default $15, the $49 plan; Christian Dec 20). Only we set it (SQL or the server
  key); the owner's limit on this screen can be the same or lower, never higher.

Set a store's plan amount: `update public.ok_settings set plan_usd = 15 where id = 1;`

## Offline

Every screen opens and works with no internet once the app has been opened online one time (the service worker keeps
an offline copy; changes wait on the device and sync later). AI buttons switch to their by-hand way while offline.
`tests/offline-test.js` cuts the network and opens all screens at every level.
