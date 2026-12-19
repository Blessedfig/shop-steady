# Downtown Stube buttons for Shopify POS

Three buttons that sit on the Shopify POS home screen, plus a page inside the Shopify admin.

- **Customer order**: staff type or dictate what the customer wants ("the third Wings of Fire, by Christmas, used is fine").
  It looks up the book, checks your shelf, prices each place to order it **including shipping**, keeps your margin
  (never under list price), and shows the arrival date. Then it reads the order back with the store's statement
  (special order, dates can slip, lost in the mail = reorder or full refund, used condition), saves it to the
  app's customer wants list, and can add the deposit to the cart.
- **Special orders**: every customer order from ask to pickup. The tile shows how many need someone now. Red alarm when
  a customer **paid a deposit and nobody ordered it**, or the date they needed it passed; amber when the seller is late,
  it's here but nobody told them, or it wasn't picked up. One tap: I ordered it (with order number), It came in, I told
  them, Picked up. Money never moves here.
- **Stock check**: scan or type to see price and how many are here, without adding anything to the cart.
- **Admin page** (Shopify admin > Apps): open requests and asks/declines for the last 30 days, with links into the full app.

The pricing rules come from the same code the app uses (`app/listorder.js`, `app/wantbook.js`), copied into
`supabase/functions/_shared/orderrules.js` by `node tools/build-shared.js`.

## One-time setup (owner)

1. **Server**: merge the PR. The `deploy-functions` workflow deploys `pos-api` once the GitHub secrets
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
   (or on the iPad: smart grid > Edit > Add tile) > add "Customer order", "Special orders" and "Stock check".

## Plans (Christian approved Dec 19 2026)
| Plan | Price | Buttons |
|---|---|---|
| Free | $0 | Stock check |
| Special orders | $14/mo | + Special orders board and the paid-but-never-ordered alarm |
| Pro | $29/mo | + Customer order (sourcing, cost with shipping, margin, arrival, read-back) |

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
