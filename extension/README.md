# Downtown Stube Helper (browser extension)

A panel that sits beside your vendors' websites (Faire, Amazon, PRH Self-Service, Macmillan, Lunar, S&S, Scholastic,
Bookazine, Hachette, HarperCollins, Edelweiss and any site you add) and brings your store's own data to the page.

What it does:

- **Your numbers on the vendor's page.** Next to every ISBN it puts a small label: on the shelf, sold in 30 days, on order, customers waiting.
  The panel shows the full picture for the item you're looking at: shelf count, your price, sales (30 days, 90 days, this year, last sold),
  cost here vs. your Shopify cost, margin, special-order price, open orders and who is waiting for it.
- **Add to open order.** One button puts the item on that vendor's open order in the app (for a customer, if it's a special order).
  It never orders anything from the vendor: you still place the order on their site.
- **✨ Bring this page into the app.** AI reads an order confirmation, invoice, cart, price list or product page and lays out what it would
  save: an order with its costs, new catalog items, vendor terms. You check and change every line, then press the save button.
  An order confirmation becomes a *sent* order in the app (so receiving can check it in), and those items come off your open order.
- **Fill vendor forms (owner only).** On a new-account form, press *Fill this form* and it types your business details
  (legal name, DBA, EIN, seller's permit, SAN, contact, address) into the **empty** boxes it recognises, outlines each one in gold,
  and **never presses Submit**. *Undo* puts the boxes back. Password, card, bank and Social Security boxes are never touched.
  The details come from your signed-in owner account (app: Settings > Business details), are not stored in the extension,
  and every use is listed in the app with the website it was for.
- **Copy codes and quantities** of the vendor's open order, to paste into their quick-order box.

Who sees what (the app's roles): staff see stock and orders; shift leads can also use *Bring in*; managers and the owner also see
cost, margin and sales and can save costs; only the owner can use business details.

## Install (Chrome or Edge), about 2 minutes

1. Download this folder: on GitHub, **Code > Download ZIP**, unzip it, and keep the `extension` folder somewhere it will stay
   (for example `Documents\Stube Helper`).
2. In Chrome open `chrome://extensions` (Edge: `edge://extensions`).
3. Turn on **Developer mode** (top right in Chrome, left side in Edge).
4. Press **Load unpacked** and pick the `extension` folder.
5. Pin it: puzzle-piece icon in the toolbar > pin **Downtown Stube Helper**.
6. Open a vendor site, press the helper's icon, and sign in with your store email. You get a 6-digit code by email, same as the app.

To update later: replace the folder with the new one and press the circle-arrow on the helper's card in `chrome://extensions`.

## Install (Firefox)

1. Open `about:debugging#/runtime/this-firefox` > **Load Temporary Add-on** > pick `extension/manifest.json`.
   (A temporary add-on is removed when Firefox closes. To keep it, the extension must be signed through addons.mozilla.org,
   free, as an "unlisted" add-on: zip the folder's contents and upload them at addons.mozilla.org/developers.)
2. The helper opens in the Firefox sidebar when you press its toolbar icon.

## Safari (later)

Safari needs the extension wrapped in a small Mac app: on a Mac with Xcode, run
`xcrun safari-web-extension-converter extension/` and build it. Safari has no side panel, so it would open as a popup instead.

## One-time setup in the database

1. Run `supabase/extension.sql` in Supabase > SQL Editor (it's also part of `supabase/go-live.sql`).
2. For **✨ Bring in**: Supabase > Edge Functions > Deploy new function > name `page-assist` > paste
   `supabase/functions/page-assist/index.ts` > Deploy. It uses the same `ANTHROPIC_API_KEY` secret as `ask` and `records-import`.
   Optional secrets: `PAGE_MODEL` (default `claude-opus-5-5`; `claude-haiku-5-5` costs much less per page) and `EXTENSION_IDS`
   (your helper's id from `chrome://extensions`, to accept calls only from it).
   The store gets 200 page reads a day; change it with `update public.page_assist_cap set per_day = 100;`.
3. In the app, **Settings > Business details**: type your details once.

## Your ordering sites

The helper can read the sites listed in `manifest.json` (`host_permissions`). To add another vendor, press **⚙** in the panel >
*Other ordering sites* and type the site (for example `lunardistribution.com`); your browser asks you to allow it.
If a site isn't linked to a vendor yet, a manager or the owner picks the vendor once in the panel and it's remembered
(`vendors.sites`).

## Rules it follows

- It never logs in to a vendor site and never stores a vendor password.
- It never presses a vendor's Submit, Next, Add to cart or Checkout button.
- Nothing is saved in the app until you press a save button in the panel.
- It only reads pages on your ordering sites, and only when the panel is open.

## Files

- `manifest.json` Manifest V3; works in Chrome, Edge and Firefox 128+ (side panel in Chrome/Edge, sidebar in Firefox).
- `panel.html`, `panel.css`, `panel.js` the panel: sign-in, lookups, add to order, Bring in, fill.
- `page.js` the small functions it runs inside the vendor page when asked: read ISBNs/prices, put badges by ISBNs, fill and undo.
- `background.js` opens the panel when you press the toolbar icon.
- Database side: `supabase/extension.sql`; AI side: `supabase/functions/page-assist`; app screen: `app/bizinfo.js`.
