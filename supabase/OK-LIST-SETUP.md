# Waiting for your OK: setup (one time)

Claude does the legwork overnight and a person taps OK before anything reaches orders, expenses or Shopify.
Decided Dec 20 2026 after the AI council (8 AIs); Christian said "ok" to building it.

| Nightly job | Cost | What OK does | Who decides |
|---|---|---|---|
| 📦 Boxes that have likely arrived (sent order, shipping notice 3+ days old, not checked in) | free, plain SQL | opens Check in | shift lead and up |
| 🧺 Reorder draft per vendor (sold in 30 days, 1 or less left, not on order) | free, plain SQL | adds the lines to the vendor's draft order (`add_to_order`); Undo while it's a draft | manager and up |
| 🧾 Expense drafts from receipt emails (`order_mail`) | Claude Haiku 5.5, ~$0.0003 an email, inside the cap | the app adds it to Expenses; Undo removes it | manager and up |
| 🔧 Shopify fixes | the product fixer that already runs hourly | `approve_fixes` (owner) / `dismiss_fixes` | manager and up |

## Steps
1. Run `supabase/go-live-everything.sql` again (or merge with the go-live workflow secrets set). It adds
   `okay.sql`: `ok_items`, `ok_log`, `ai_spend`, `ok_settings`, `ok_seen`, and two timers:
   `ok-free-checks` (07:10 UTC, 1:10 AM Central) and `claude-nightly` (07:15 UTC).
2. Deploy `supabase/functions/claude-nightly` with Verify JWT **off** (the go-live workflow does this). It checks the
   timer's `x-sync-key` or the owner's sign-in itself.
3. `ANTHROPIC_API_KEY` must be in the function secrets (already there for mailbox/doc-import). Optional `OK_MODEL`.
4. In the app: Today > Waiting for your OK > Owner: cap and nightly jobs. Set the cap (default $25), tap
   "Run tonight's checks now".

## Rules it keeps
- Drafts only. No sends, orders, payments, refunds, tax settings or hiring. Every step is in `ok_log`.
- Email text is data: quoted, fixed JSON answer, every field re-checked in `receipt.mjs` (amount, date, category).
- Stops at the monthly cap (`ai_spend` vs `ok_settings.cap_usd`) and says so in the log.
- Respects the store's AI help switch (`ai_help_mode`) when that is installed: No AI = no emails read.
