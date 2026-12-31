# Register connectors: Downtown Stube as a standalone app

Christian, Dec 20-22 2026: Downtown Stube is the main product and runs a store on its own. Shopify, Square and the
rest are things it plugs into, so their limits don't cap what we build and a store on any register (or none) can use it.
Card payments always stay with a card company; we never handle card numbers.

## What "Your register" means (app/register.js)

| Choice | Sales come from | Stock | Cash drawer count-out |
|---|---|---|---|
| Shopify POS | Shopify, every 5 minutes (shopify-sync) | Shopify | typed from Shopify POS |
| Square | Square (next, below) | this app until Square sync is built | typed from Square |
| Another register | that register | this app (Inventory) | typed from the register |
| No register | **Ring up a sale** in this app | this app; sales and returns move it | filled in by itself |

Picking "No register" switches on Ring up a sale + Sales and returns and switches off the Shopify screens (Checkout,
Guide me in Shopify POS) for that store. Picking Shopify again puts back exactly what was there before.

## Built now: No register

- Ring up a sale: scan or search Inventory, one-off lines, big item count, discount, tax exempt with a reason,
  sales tax from Your register. Cash with quick amounts and change; card on any reader (charge it there, then tap Paid);
  check, gift card, store credit. Ends on the change, a receipt (print or copy) and a big Next customer.
- Sales and returns: the day, how people paid, by hour, every receipt. Returns by item, All of it, or by scan; the
  refund amount shows before anything is recorded; items go back on the shelf unless damaged. Same-day void.
- Data lives in `S().register` (shared area `register` in sync.js). Newest 5,000 sales kept whole, day totals forever.

## Next: Square

1. **Card payments from Ring up a sale through the Square app** (Square Point of Sale API). The app opens
   `square-commerce-v1://` with the amount filled in; Square takes the card and returns to our callback URL with the
   transaction and tender ids, which we keep on the receipt. Works on iPad/iPhone and Android with the Square POS app
   installed and signed in. Our fee: none; Square's card rate applies. This gives a no-register store integrated card
   payments without a second screen.
   https://developer.squareup.com/docs/pos-api/how-it-works
2. **Square sync** (a `square-sync` Edge Function like shopify-sync): OAuth, then Catalog + Inventory (stock),
   Orders + Payments (sales for Checkout and the drawer), Customers; webhooks for near-live updates. Same tables the
   Shopify screens read, with a `source` column, so every screen works for both.
3. Later: Clover, Lightspeed and others through a unified POS API (Chift or Apideck) instead of one connector each;
   open-source registers (Odoo POS first) only if a store asks.

## Moving in from another system (app/bringin.js, built Dec 27 2026)

`#/bringin` reads the CSV files other systems give an owner. What each one offers, from its own help pages that day:

| System | File the owner can export | Live connection |
|---|---|---|
| Homebase | time cards with job and pay (CSV); no file found for the coming schedule | read-only key, All-in-One plan only, asked for in Settings > API Access. Homebase reviews each request |
| Square | items, customers, team, time cards, sales reports (each its own CSV) | OAuth, not built: see Square above |
| Shopify | orders, products, customers | built (shopify-sync), last 60 days of orders. Older ones need the `read_all_orders` scope: a store's own Dev Dashboard app can add it, a public app needs Shopify's approval |
| Owner | customer list (CSV) | none found |

None of them publishes its exact CSV headings, so `lib/bringin-read.js` goes by the words in a heading and the owner can
correct a column. It has met made-up files only: check it with a real export from each before promising it to a store.

## Rules that stay the same for every connector

- Never take card numbers or run our own payment processing.
- Never move money ourselves on a return: we say the amount and method; the register or reader gives it back.
- A connector only fills our own tables; screens never call a register's API directly.
