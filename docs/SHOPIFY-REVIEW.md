# App Store review: what we would send, and what stops us sending it

**Not submitted.** Christian submits, after the blockers are gone. Written Dec 24 2026.

Each Shopify fact below is marked. **[code]** = read in Shopify's own published libraries (`@shopify/shopify-api` 15.2,
`shopify-app-remix`, `polaris-types`, CLI) on Dec 24. **[title]** = only the title of a shopify.dev page was seen.
**[open]** = from memory or our Dec 19-22 notes; read the page before relying on it.

## Private link first
We sign a store up, make its database, then send it the install link. The listing stays out of App Store search ("unlisted"), and
our understanding is that Shopify reviews it all the same [open]. This was Claude's call on Dec 24, not Christian's own pick, and it can change.
An open listing needs automatic store setup first: a stranger who installs has no Downtown Stube store to get a connect code from.

## What stops us
| | Why | Who |
|---|---|---|
| A paid web host | GitHub Pages can't set page headers and bars selling software from it. See *Page header*. | Christian: costs money |
| The hub's Supabase project | About $10 a month. | Christian: costs money |
| A Partner account and the public app | About $19 to register [open]. The home store's private app can't be turned public. | Christian: his sign-in |
| Prices | $14 and $29 here; the billing work suggests $79 for the whole app. Settle what each buys. | Christian picks |
| Privacy policy | See below. The drafts still wait for a lawyer. | Christian, lawyer |
| A run on a real development store | Everything so far met a stand-in for Shopify. | Claude, once the above exist |

## Shopify's rules, against the code
| Rule | Ours |
|---|---|
| New public apps need access that expires (since April 1 2026; every public app by January 1 2027) [title: [new apps](https://shopify.dev/changelog/posts/expiring-offline-access-tokens-required-for-public-apps-april-1-2026), [all apps](https://shopify.dev/changelog/posts/expiring-offline-access-tokens-required-for-all-public-apps-as-of-january-1-2027)] | Done. The exchange and renewal calls send the same fields as Shopify's library [code]. |
| Session token on every call from the page and the buttons [code] | Done. Checked: signature, app, dates, shop. |
| Three privacy webhooks, 401 for a bad signature | Built. Topic names and config [code]; the 30-day and 48-hour periods and message contents [open]. |
| Page header that limits who can frame the page | **Not done**, needs the host. |
| Nobody types a shop address | Done. The code names a Downtown Stube store, not a shop. |
| Charges go through Shopify [open] | The buttons follow the Shopify plan when `POS_BILLING=on`. The plans themselves are made in the Partner Dashboard. |
| Protected customer data request [open] | Answers below. |

**Page header.** Shopify's library sends this, with the shop taken from the page's `?shop=` after checking it ends in `.myshopify.com` [code]:

    Content-Security-Policy: frame-ancestors https://<shop>.myshopify.com https://admin.shopify.com;

It differs per shop, and Shopify has a check named "[frame-ancestors uses a wildcard](https://shopify.dev/docs/apps/build/security/app-security-checks/static-frame-ancestors)"
[title], so one fixed header for everyone is likely to be flagged. The host must be able to run a few lines of code for `shopify-store.html`.

## Permissions, and what each is for
| Permission | Shown to the reviewer in |
|---|---|
| `read_products`, `read_inventory`, `read_locations` | Stock check: price and count by scan |
| `read_orders`, `read_returns` | Return or exchange guide: what was bought, what already came back |

The rest is optional and asked for later. Nothing in the review build should need it; confirm that on the development store.

## Customer data answers (draft)
- **What we use:** order lines and return status; a customer's id, email and phone in privacy requests. Special orders hold the name and contact that staff type.
- **Why:** to take, track and hand over a customer's special order, and to guide a return.
- **Not used for:** ads, profiles, selling, or automated decisions about a person.
- **Where:** one database per store, in Supabase. The hub holds none, except a privacy request until the store has handled it.
- **Who:** the people the store's owner lets in, by role.
- **How long:** until the store deletes it, or Shopify sends its delete message after the app is removed.
- **Don't claim yet:** tested backups, an access log for customer data, a written breach plan, or staff training on it. We don't have them.

## Privacy policy: what it must add first
Lists no Gmail, Zoho, Facebook, Amazon, Resend or Open Library. Says 60 days to delete and 90 for backups, where Shopify's delete message is
expected to be done within 30 [open]. Says "private testing". Doesn't mention the hub or Shopify's privacy messages.

## Listing
Words and prices: `docs/SHOPIFY-APP-LISTING.md`. Still to make: icon, screenshots of the register and the admin page, a short screen recording of the
whole flow. Take sizes and limits from the requirements page [open]. Support contact and the privacy policy's address are required too [open].

## Notes for the reviewer (draft)
> Downtown Stube adds buttons to Shopify POS for customer special orders. Each merchant's data is in its own database, so the app is linked once with a code.
> 1. Install the app and open it in Shopify admin.
> 2. In another tab open [test store address] and sign in as [reviewer sign-in]. Go to Stock, then Shopify, and tap *Get a connect code*.
> 3. Type the code in Shopify admin and press *Yes, connect*.
> 4. In Shopify POS, touch and hold an empty spot on the home screen, tap *Add tile*, then *App*, and add the Downtown Stube buttons.
> 5. *Stock check*: scan or type any product. *Customer order*: take an order. *Special orders*: move it along to picked up.
> 6. On any order, open the menu and choose *Return or exchange guide*. It gives directions; Shopify does the refund.
> 7. Remove the app. Access is dropped at once.

The test store must be a separate one with made-up customers, never the home store. The reviewer's sign-in can't use two-step codes sent to our phone.

## Before submitting
1. Read these and clear every [open] and [title]: [requirements](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements),
   [expiring access](https://shopify.dev/docs/apps/build/security/credentials-and-data/use-expiring-offline-access-tokens),
   [October 2026 security update](https://shopify.dev/changelog/blog/app-security-updates-october-2026), the privacy webhook and protected customer data pages.
2. Walk the seven reviewer steps on a development store, on a real iPad.
3. Send all three privacy messages with Shopify's own test tool and see them handled.
