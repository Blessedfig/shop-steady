# Shopify for stores other than ours

The home store uses its own private Shopify app and calls its own server, and keeps doing so. Other stores install
one public app. Shopify knows one address for it, `shopify-hub`, which finds the store and passes the call on.

    POS buttons and the page in Shopify admin ─┐
    Shopify's messages (removed, privacy) ─────┤→ shopify-hub ─→ that store's own pos-api / shopify-link ─→ its own database
    a store renewing its access ───────────────┘   (which shop is which store; the app's secret)

## Rules it keeps
- **The app's secret is only in the hub.** Each store shares a different key with the hub, so one store's key opens nothing else.
- **The hub keeps no access, sales or customers.** It holds which shop belongs to which store, and a privacy request until the store has handled it.
- **One shop, one store.** A store that has a shop refuses a second one, so two shops' sales never mix.
- **Nobody types a shop address.** The owner taps *Get a connect code* in Stock > Shopify and types it in Shopify admin, which names the store and waits for a yes. Codes last 15 minutes, work once, and guessing is cut off after 8 tries.
- The hub runs in its own Supabase project. The tool refuses any store's project, ours included.

## Access that runs out
A public app's access lasts an hour. `_shared/shopify-token.ts` renews it through the hub before each use. If two calls need it at
once, one renews and the other waits. Fetching new
access takes the same claim, because Shopify retires one of the two if both happen at once. If renewing fails, opening the app in Shopify admin fixes it.
A store that goes 90 days without renewing has to be opened there too.
Anything that calls Shopify must use `freshToken()`, not `shopify_conn.access_token`.

## Privacy requests
| Shopify sends | What happens |
|---|---|
| `customers/data_request` | Everything held on that customer is gathered. The owner sees it in Stock > Shopify with a 30-day date, saves the file, answers the customer, marks it done, and the copy is deleted. |
| `customers/redact` | Their Shopify record, name on sales, customer memory, counter requests and suggested notes are cleaned at once, older Undo copies included. The sale and its money stay. A rewards account is the customer's own sign-in, so it is left for the owner to remove. |
| `shop/redact` (48 hours after removal) | Everything that came from Shopify is deleted, and counter requests lose names and contacts. The store's own records stay. If the shop installed the app again meanwhile, nothing is deleted. |
| `app/uninstalled` | Access is dropped at once. |

A message is saved before Shopify hears "ok". If the store is down, a timer tries every 10 minutes; `--status` lists what is waiting.
People are matched by Shopify id, email or phone, never by name alone.

**Not covered:** a phone that was offline can send back an old copy of a record; backups keep a deleted customer until they age out; a
name typed into free text (a note about an order, say) with no email or phone beside it is not found.

## Merging this changes the live store
`go-live.yml` runs by itself on every merge to main: it applies `shopify-link.sql` to the home store's database and deploys the changed
`pos-api`, `rewards` and `shopify-sync`, plus the new `shopify-link`. The home store's Shopify access is used as before, but those
functions are live from that minute. After merging, check Stock check on the register, a rewards sale and one Shopify sync. `shopify-hub` is not deployed.

## Turning it on
Each step needs Christian's OK: 1 and 2 cost money, 4 creates something public.
1. A host that can set page headers (see docs/SHOPIFY-REVIEW.md) serving `app/`.
2. A new, empty Supabase project for the hub.
3. `node tools/update-stores.mjs --apply` so each store has `shopify-link.sql`.
4. A second app in the Shopify Dev Dashboard, set to public distribution.
5. `node tools/shopify-hub.mjs --setup --hub <project> --client-id <id> --site https://<host>/app/ --apply`, then commit the three files.
6. `node tools/shopify-hub.mjs --store <code> --apply` for each store.
7. `cd shopify-app && npx shopify app deploy --config public`

## When Shopify charges a store
Our billing (PR 188) asks `shopify-hub/billing` which shop a store linked, then asks Shopify whether that shop has our plan. Off until the same random
`HUB_BILLING_KEY` (32 letters or more) is set as a secret on the hub and on the billing side. 48 hours after the app is removed the link is deleted, and the answer becomes "never linked".
Leave `POS_BILLING` off: it reads `activeSubscriptions`, which Shopify says not to rely on, because a cancelled plan
disappears from it while its paid days still run.

## Tests
`tests/shopify-hub-test.mjs` runs two shops and two stores on real throwaway databases with a stand-in for Shopify.
`tests/shopify-store-test.js` runs the two connect screens. Neither has met the real Shopify; the first real run should be a Shopify development store.
