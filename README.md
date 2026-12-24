# Downtown Stube

*Stube* (say "SHTOO-beh") is the cozy back room of a Wisconsin German tavern, where the regulars and the crew gather. That is the idea: one warm room where a small shop's team finds what it needs today.

A staff and owner app for small brick-and-mortar businesses: retail shops, bookstores, cafés and service businesses.
Built first for The Blessed Fig Tree (an independent bookstore with rooms upstairs), and set up so any small business can use it.

**Goals:** easier management for owners, happier staff through clear communication with almost no training, and better data for decisions.

Live test version: https://blessedfig.github.io/shop-steady/app/ (made-up sample data, kept in your browser only).

## Reading the code
New here? Start with **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**, a fifteen-minute tour, then **[STYLE.md](STYLE.md)** for the house rules.
`npm install` once, then `npm run lint` runs the same style checks as CI. What is being tidied next, and why, is in [docs/CLEANUP-PLAN.md](docs/CLEANUP-PLAN.md).

## What's here now
- **Sign-in and roles:** invite-only sign-in (password or emailed code), stays signed in. Four role tiers (staff, shift lead, manager, owner); the owner switches each module on or off per role.
- **Business types:** each location picks a type (bookstore, retail shop, café, services or rentals) under **Setup**. The type sets the role names and which modules start on. The owner can rename any role.
- **Inventory and reorders:** stock by ISBN or SKU, low-stock flags, suggested orders grouped by supplier (CSV download), consignment and used copies.
- **Product fixer:** every hour it checks every Shopify product and lines up fixes: missing ISBNs and barcodes (from the SKU, the title, a Faire order, or a Google Books / Open Library lookup), a Faire case or order total saved as the cost of one item, a missing or case-sized retail price, product type and stock tracking. Upload Faire order exports for exact costs. The owner approves fixes (or lets a rule fix on its own) before anything changes in Shopify; every fix can be undone. Setup: `supabase/PRODUCT-FIX.md`.
- **Orders to vendors:** one order per publisher or distributor built from Title search, stock per line, order file / paste list / email / ordering link, then it waits in Receiving.
- **Title search and catalogs:** one search across every vendor's title list with stock at each vendor, cost, margin and special-order price; managers load ONIX feeds, CSV title lists, Faire exports and stock files (see `supabase/CATALOG.md`).
- **Quick notes ("a customer wants…"):** one box, type or talk, opens first on your phone until you switch it off (work mode). Store mode has a no-PIN button that only adds a note, and owners can make a private add-only link (`app/jot.html`, no sign-in, `supabase/jot.sql`). Leads sort them into special orders or the reorder list.
- **Expenses:** receipt log by category and an owner spending card on Home.
- **Special orders:** deposits (full prepayment when the vendor won't take it back), a pickup message to copy, email or text, a contact log, and a waiting-for-pickup list with weekly reminders and a 30-day hold.
- **Events and community impact:** log events, partners and giving; a quarterly or yearly impact report to copy into a letter or grant form.
- **Good-practice nudges:** two weeks' schedule notice, 10 hours' rest between shifts, checklists of 9 steps or fewer, vendor claim dates for short or damaged shipments.
- **Your data is yours:** the owner can download everything in one file under Setup, with a monthly reminder. See security.html for how data is protected.
- **Hand-over and first days:** set a store up once so someone new runs it within days. Three ways in: taking over a running store (the manager quit, or the owner lost touch), opening a brand-new store, or a new hire. The hand-over pulls in what the app already knows (Shopify vendors, bills from expenses, customers with special orders) and captures hours, the weekly rhythm, opening and closing, how each vendor takes orders, regulars, the money picture, who to call and what only the old manager knew. That becomes "How this store runs" (also read by Ask) and a day-by-day plan: 5 days for an owner, 4 for a manager, 3 for a hire, 8 stages for a first-time founder. June (`app/june.js`) opens Today and the Front desk home like a text conversation: a greeting, the one next step, tap-to-reply prompts and "Ask June anything". "Ask June" sits on every other screen. Answers come instantly from the plan, "How this store runs", each screen's how-to, the guides and lessons (the mentors chime in with their own bubbles), then the Ask assistant when signed in; New or Expert help for every role; "?" on every screen. Design notes: `docs/TUTORIAL-DESIGN.md`. Run `supabase/handover.sql` (part 15 of go-live.sql).
- **Payroll (owner only):** pay runs from the time clock with overtime per workweek, a file for Gusto or QuickBooks Payroll (they withhold federal and Wisconsin taxes, pay staff and file 941, WT-6, W-2s), the employer's cost, paid runs added to Expenses, and new-hire paperwork and deadlines. Turn on with `supabase/payroll.sql`.
- **Store rewards (customer app):** `app/rewards.html` is a rewards app customers add to their home screen, like the big chains have. It has points on every Shopify sale, levels, single-use reward codes for Shopify POS, member deals and "hold a book" requests. Staff and owners manage it under **Store rewards**. Setup is in `supabase/REWARDS-SETUP.md`.
- **Store facts, told once (#/facts):** rooms and sizes, open hours, place, margin target, routines and the rest live in typed database tables (`supabase/facts.sql`), and every screen reads them through `A.facts` (`app/facts.js`, list in `app/facts-data.js`). Each fact shows where it is used. "Say it" turns a spoken or typed sentence into fields with plain rules, and nothing is saved until the owner ticks it.
- **Many stores, kept apart:** every store has its own private database; a store code opens the right one (`app/stores.js`, `app/store.html`). Set one up with `tools/new-store.mjs`. How it works: `docs/STORES.md`.
- **Paying for the app:** one flat fee per store through Stripe, with a free trial (`app/billing.js`, `supabase/functions/billing`). Off until a Stripe key and a price are set. How it works: `docs/BILLING.md`.
- **Connect your AI (#/connectai):** each person can add the store to their own Claude or ChatGPT (a remote MCP server, `supabase/functions/store-mcp`, signed in through Supabase Auth's OAuth server as that person). It answers "what's on today?", "what needs reordering?", "who's this customer?" from the store's records at their level, and can only suggest a customer note, an order line or an expense, which waits for a person to tap Accept. The owner turns it on, caps its level and sees a log. Setup and the directory checklists: `supabase/AI-CONNECT-SETUP.md`.
- Installable on phones (PWA), Android test build, accessibility and security checks on every change.

## Coming next
1. Shifts and staff: store-mode tablet with personal PINs, time clock, scheduling, pay rates and overtime, daily checklists.
2. Inventory and ordering: Shopify sync, Faire, one search across suppliers, special orders priced with a set margin.
3. Decision planners: "Should I hire?" and other big first-time owner decisions.
4. Owner tools, staff playbook and community impact report.

## Run it locally
`python3 -m http.server 8000` in this folder, then open http://localhost:8000/app/ . It runs in demo mode until `app/config.js` has real Supabase values (see `supabase/setup.sql`).

## Rules
- The repo is public. Never commit keys, passwords, customer data or staff data. Secret keys live only in Supabase secrets.
- Take card payments in a real POS (Shopify POS) or Stripe, never in this code.
- Business and legal notes are best readings, not legal, tax or financial advice. Each links to the agency to confirm with.

Built from the reusable parts of Steady Shift (github.com/Blessedfig/steady-shift).
Standing on the shoulders of many: see [THANKS.md](THANKS.md).
