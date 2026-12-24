# App Store review: what we would send, and what stops us sending it

**Not submitted.** Christian submits, after the blockers are gone. Written Dec 24 2026.

Shopify's pages were read on Dec 24 ([requirements](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements), [expiring access](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/offline-access-tokens),
[privacy messages](https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance), [customer data](https://shopify.dev/docs/apps/launch/protected-customer-data), [October security update](https://shopify.dev/changelog/blog/app-security-updates-october-2026)),
through a tool that summarises them, so read the page itself before relying on exact words. **[open]** = not confirmed.

## Private link first
We sign a store up, make its database, then send it the install link. The listing is set to "limited visibility", which
keeps it out of App Store search. Shopify staff say [unlisted apps are reviewed too, under the same rules](https://community.shopify.dev/t/unlisted-public-app-is-shopify-billing-api-mandatory-or-can-we-use-stripe/32021). This was Claude's call on Dec 24, not Christian's own pick, and it can change.
An open listing needs automatic store setup first: a stranger who installs has no Downtown Stube store to get a connect code from.

## What stops us
| | Why | Who |
|---|---|---|
| A paid web host | GitHub Pages can't set page headers and bars selling software from it. See *Page header*. | Christian: costs money |
| The hub's Supabase project | About $10 a month. | Christian: costs money |
| A Partner account and the public app | About $19 to register (our Dec 19 note). The home store's private app can't be turned public. | Christian: his sign-in |
| Prices | $14 and $29 here; the billing work suggests $79 for the whole app. Settle what each buys, and see *Who charges the store*. | Christian picks |
| Privacy policy | See below. The drafts still wait for a lawyer. | Christian, lawyer |
| A run on a real development store | Everything so far met a stand-in for Shopify. | Claude, once the above exist |

## Shopify's rules, against the code
| Rule | Ours |
|---|---|
| Access must expire: apps made since December 1 2026 from the start, every public app by January 1 2027 | Done. One hour, renewed through the hub. |
| Fetching new access and renewing old access must not overlap | Done. Both take the same claim. |
| Sign in with Shopify's session token, no cookies needed (1.1.1) | Done. |
| Never ask for a shop address (2.3.1) | Done. The code names a Downtown Stube store, not a shop. |
| Newest App Bridge, loaded before other scripts (2.2.3); GraphQL only (2.2.4) | Done. |
| Three privacy messages: 200s, 401 for a bad signature, done within 30 days | Done. Deletions run at once; data requests show the owner a 30-day date. |
| Page header that limits who can frame the page | **Not done**, needs the host. |
| All charges through Shopify (1.2.1); change plan without asking us (1.2.3) | **Partly.** The hub can tell our billing which shop to look up (off for now). The page still needs a *Change plan* button, once the plans exist. |
| No link to another register system (1.1.8) | Keep it that way: the public app and its listing must not offer Square or our own register mode. |
| Only the permissions used (3.2) | Done, below. |
| Outside servers declared (`network_access`) | Required for apps that touch the online store. Ours doesn't, so it isn't in the settings file. |
| Ask for access to customer data | Answers below. Orders count, even with no name read. |

**Who charges the store.** An unlisted app gets no exception: a store that comes to us through Shopify pays through Shopify. Staff also wrote that
existing direct customers needn't be moved. Whether a store *we* sign up and then send the link counts as direct is [open]. Ask Shopify before
charging such a store ourselves.

**Page header.** Shopify's library sends this, with the shop taken from the page's `?shop=` after checking it ends in `.myshopify.com`:

    Content-Security-Policy: frame-ancestors https://<shop>.myshopify.com https://admin.shopify.com;

It differs per shop. Shopify's security check rates a wildcard such as `https://*.myshopify.com` as a high-severity finding, so one fixed header for everyone
won't do. The host must be able to run a few lines of code for `shopify-store.html`.

## Permissions, and what each is for
| Permission | Shown to the reviewer in |
|---|---|
| `read_products`, `read_inventory`, `read_locations` | Stock check: price and count by scan |
| `read_orders`, `read_returns` | Return or exchange guide: what was bought, what already came back |

The rest is optional and asked for later. Nothing in the review build should need it; confirm that on the development store.

## Customer data answers (draft)
Ask for level 1 (orders) only. No name, email, phone or address is read from Shopify by the review build; staff type those into a special order. Privacy
messages do carry an email and phone, used only to find and delete.

| Shopify asks | Our honest answer |
|---|---|
| Only the minimum, told to merchants, used only for that | Yes: order lines and return status, to guide a return |
| Consent and opt-outs; automated decisions | No ads, no selling, no automated decisions about a person |
| Agreement with merchants | **Not yet.** The Data Agreement is a draft waiting for a lawyer. |
| Kept no longer than needed | **Partly.** Deleted when Shopify says so. No time limit is set for a store that stays. |
| Encrypted stored and in transit | In transit yes. Stored: Supabase says it does [open]. |

Turning on the optional customer features (names, emails) moves the app to level 2, which also asks for encrypted backups, an access log,
separate test data, loss prevention, strong staff passwords and an incident plan. We lack the log, the plan and tested backups. **Leave those features out of the first version.**

## Privacy policy: what it must add first
Lists no Gmail, Zoho, Facebook, Amazon, Resend or Open Library. Says 60 days to delete and 90 for backups, where Shopify's delete message is
due within 30. Says "private testing". Doesn't mention the hub or Shopify's privacy messages.

## Listing
Words and prices: `docs/SHOPIFY-APP-LISTING.md`. Change before sending: it says no rival "has reviews" and names what others lack, and Shopify allows no
statistics, superlatives or unproven claims (4.3), and prices only in the pricing section (4.2). Still to make: icon, screenshots of the real screens with no
browser window around them, a step-by-step recording in English (4.5.3), and an emergency contact in the Partner Dashboard (4.5.6).

## Notes for the reviewer (draft)
> Downtown Stube adds buttons to Shopify POS for customer special orders. Each merchant's data is in its own database, so the app is linked once with a code.
> 1. Install the app and open it in Shopify admin.
> 2. In another tab open [test store address] and sign in as [reviewer sign-in]. Go to Stock, then Shopify, and tap *Get a connect code*.
> 3. Type the code in Shopify admin and press *Yes, connect*.
> 4. In Shopify POS, touch and hold an empty spot on the home screen, tap *Add tile*, then *App*, and add the Downtown Stube buttons.
> 5. *Stock check*: scan or type any product. *Customer order*: take an order. *Special orders*: move it along to picked up.
> 6. On any order, open the menu and choose *Return or exchange guide*. It gives directions; Shopify does the refund.
> 7. Remove the app. Access is dropped at once.

The test store must be a separate one with made-up customers, never the home store. The reviewer's sign-in
must work without a two-step code, and keep working after approval (4.5.5).

## Before submitting
1. Walk the seven reviewer steps on a development store, on a real iPad.
2. Send all three privacy messages with Shopify's own test tool and see them handled.
3. Run `shopify app security check --config public --include-dir ../app --include-dir ../supabase/functions` in `shopify-app/`. Shopify says to run it before every
   release. It needs a Shopify sign-in, so it hasn't been run.
4. Clear what is still marked [open].
