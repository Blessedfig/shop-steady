# Downtown Stube buttons for Shopify POS

Five buttons, an order-screen guide that sit on the Shopify POS home screen, plus a page inside the Shopify admin.

- **Customer order**: talk or type the whole order in one go ("after god one through five, two of dune, by Christmas, used is
  fine, for Pat"), or scan. Every book fills in: on the shelf (Shopify's live count) or where to order it, our cost, the price and
  the day it gets here, with one total and the words to say. All on the shelf: one tap puts them in the sale. Something to order:
  their name, then the customer taps yes on their own screen (deposit or paid in full). Shelf books go in the cart as real
  products and each ordered book as a custom sale with its title and ISBN; the orders are saved to the store's list. The next
  tap is Checkout. **From a phone** (Dec 26): talk the order into the app (Listen for an order), tap Send to the register, and it
  waits at the top of this button: one tap fills it with today's stock and prices, no keyboard (pos-api `till`, `till-done`; it
  waits in the shared `wants` area as `till`). One scanned or typed book shows price and count at once, like Stock check.
  Rules: `app/fastorder.js` (pos-api `fast`, `saveall`). No AI. Deploy pos-api before this extension.
- **Special orders**: every customer order from ask to pickup. The tile shows how many need someone now. Red alarm when
  a customer **paid a deposit and nobody ordered it**, or the date they needed it passed; amber when the seller is late,
  it's here but nobody told them, or it wasn't picked up. One tap: I ordered it (with order number), It came in, I told
  them, Picked up. Money never moves here.
- **Return or exchange guide** (on any order: tap the order's menu): before anyone taps Refund, it shows exactly what
  to tap per item ("return all" in one list, since POS has no select-all), where the money will go, warnings (gift card,
  two payments, past the store's return days, an open return), and for an exchange on Basic: refund to store credit,
  then a new sale. It never moves money; staff finish on Shopify's screens.
- **Ready to open?**: internet, card reader, scanner, receipt printer (test slip), cash drawer, each with the fix.
  The last result shows on the admin page.
- **Help me**: staff say (iPad keyboard 🎤) or tap what they need: "order a book for a guest", "gift card", "check out",
  "look up", "return"… Each step shows a simplified picture of the POS screen with the button circled
  (`app/posguide-art/`, drawn by `node tools/posguide-art.js`), what to tap, and "I'm stuck" tips. POS apps can't
  speak or draw over Shopify's screens; for read-aloud, turn on iPad Speak Screen. Hands-free talk-through (reads each
  step, listens for "next", "back", "I'm stuck") is in the Downtown Stube app's Guide me on a phone.
- **Send to desk**: the counter asks the owner or a manager (OK needed, stuck, return, price, other); the answer pops
  up on the tile within seconds with what to do next. Answered in Downtown Stube > Desk (`#/desk`) on a computer or a
  phone; two desks can be open, the first answer counts. Legal notes: `docs/DESK-STATION-LEGAL.md`.
- **Stock check**: scan or type to see price and how many are here, without adding anything to the cart.
- **Admin page** (Shopify admin > Apps): open requests and asks/declines for the last 30 days, with links into the full app.

The pricing rules come from the same code the app uses (`app/listorder.js`, `app/wantbook.js`), copied into
`supabase/functions/_shared/orderrules.js` by `node tools/build-shared.js`.

## One-time setup (owner)

1. **Server**: merge the PR. The `Go live` workflow (`.github/workflows/go-live.yml`) deploys `pos-api` once the GitHub secrets
   `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` exist. If `supabase/server-access.sql` was never run, paste it
   in the Supabase SQL editor once.
2. **Client ID** (done Dec 19 2026): the Dev Dashboard "Downtown Stube" Client ID is in
   - `shopify-app/shopify.app.toml` (`client_id`)
   - `app/shopify-admin.html` (`<meta name="shopify-api-key">`)
   The server already has it as the Supabase secret `SHOPIFY_CLIENT_ID` (with `SHOPIFY_CLIENT_SECRET`).
3. **Deploy the buttons** (needs your Shopify developer sign-in, a computer with Node 20+):
   ```
   cd shopify-app
   npm install
   npx shopify app deploy
   ```
4. **Add the tiles in POS**: Shopify admin > Settings > Apps and sales channels > Point of Sale > Customize POS
   (or on the iPad: smart grid > Edit > Add tile) > add "Send to desk", "Help me", "Customer order", "Special orders", "Ready to open?" and "Stock check". Put them on one smart-grid page
   called "Counter mode". The return guide appears by itself in each order's menu.
5. **Store credit refunds** (for the return guide's store-credit steps): Shopify admin > Settings > Apps and sales
   channels > Point of Sale > turn on refunding to store credit. Staff need the "Refund orders" permission.

## Plans (Christian approved Dec 19 2026)
| Plan | Price | Buttons |
|---|---|---|
| Free | $0 | Stock check, Ready to open?, Help me, Send to desk |
| Special orders | $14/mo | + Special orders board and the paid-but-never-ordered alarm |
| Pro | $29/mo | + Customer order (sourcing, cost with shipping, margin, arrival, read-back), Return or exchange guide |

Shopify bills App Store plans (App Store rule 1.2). Set them up as Managed Pricing in the Partner Dashboard with the
names "Special orders" and "Pro". The server reads the store's active subscription only when the Supabase secret
`POS_BILLING=on`; with it off (our own store) everything is unlocked.

Before a public App Store listing, the backend must hold each store's data separately (today `pos-api` serves one
connected store). Listing words: `docs/SHOPIFY-APP-LISTING.md`.

## Voice
POS buttons can't use the microphone. Tap the text box and press the 🎤 on the iPad keyboard to dictate.
Nothing is recorded; the written copy (text or receipt) is the record.

## Tests
```
node tests/pos-api-fn-test.mjs
node tests/shopify-ext-test.mjs
node tools/bundle-pos.js   # needs npm install in shopify-app first
```
