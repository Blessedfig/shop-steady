# How stores pay for the app

One flat monthly fee per store, never per person. Each store code pays once, however many people work there.
The Blessed Fig Tree (the home store) never pays.

**Nothing is switched on.** Until there is a Stripe key and a price, or the Shopify settings below, billing answers "off", the app is free, and no trial starts.

## What a store's owner sees
1. The first time they open the app, a 14-day free trial starts. No card needed.
2. **Settings > Plan and billing** shows the price and the date of the first charge. "Set up payment" opens Stripe's page. Paying early keeps the free days, except in the last 2: Stripe can't start a plan that soon, so the first charge is that day, and the screen says so.
3. Later, the same screen opens Stripe's page to change the card, see receipts or cancel. Canceling keeps the app open for the days paid for.

| What happens | How long the app stays open |
| --- | --- |
| Trial ends, no plan | 7 more days, then it pauses |
| A payment fails | 14 days to fix it, then it pauses |
| Owner cancels | Until the end of the days paid for |
| Plan canceled right away in Stripe (a refund) | Pauses at once |
| Billing can't be reached | Stays open |

Paused means the screens close, for everyone, except the time clock, schedule, timesheets, sign-in safety, the full data download and
the billing screen. Nothing is deleted. The pause is in the app's screens, not in the database, so it is a firm reminder and not a lock.

## Where it lives
- `supabase/functions/billing`: the only code that talks to Stripe. It runs in one project for every store, at the address in `app/config.js` (`STUBE_BILLING`). The deploy script also puts it in the other stores' projects, where it has no key and stays off.
- `supabase/billing.sql`: one table, `store_billing`, in that same project only. It holds the store code, dates and Stripe's ids. No names, emails or cards. Only the function can read it.
- `app/billing.js`: the screen, the reminders on Today and the pause.
- `tools/stripe-setup.mjs`: makes the plan, price, owner's page and message address in Stripe. The price is set only there.

The app sends a store code and the person's sign-in. The function looks the store up in our own list (`app/stores/`), and asks that store's
database who the person is. One store's owner can't pay for, cancel or see another store.

## Turn it on in test mode (no real money)
1. Make a Stripe account for the business that will sell the app. Keep it apart from the bookstore's phone-order deposits.
2. Copy the **test** secret key (`sk_test_...`). On a private computer: `STRIPE_SECRET_KEY=sk_test_... node tools/stripe-setup.mjs --price 79` says what it would do. Add `--apply` to do it. It prints a signing secret once.
3. In Supabase > Edge Functions > Secrets, save `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
4. Supabase > SQL Editor: paste `supabase/billing.sql`, Run.
5. Deploy the functions as usual. `billing` needs "Verify JWT" off; the deploy script does that.
6. As a test store's owner, pay with card `4242 4242 4242 4242`. To see a failed renewal, use Stripe's test clocks.

As the home store's owner, **Settings > Plan and billing** lists every store. There you can add 14 free days or make a store free.

## Before real money
- The refund, cancellation and legal papers, approved. The price is settled: $79 a month per store (Christian, Dec 24, 2026).
- In Stripe: business and bank details, failed-payment emails on, retries set to 2 weeks, then cancel.
- Sales tax: ask an accountant whether and where it is owed. Then set up Stripe Tax and save the secret `STRIPE_TAX=on`.
- Run the setup tool with the live key and `--live`, and replace both secrets. Test customers are forgotten by themselves.

## Changing things
- **Price:** run the setup tool with the new `--price`. New stores pay it; stores already paying keep their old price.
- **A discount** (founding stores, for example): make a coupon and promotion code in Stripe. The payment page accepts codes.
- **A refund:** give it in Stripe. To close the store too, cancel its plan there "immediately".
- **Stores that use the public Shopify app** (listed or by install link) must pay through Shopify, not Stripe, when Shopify brought them to us. Shopify staff [say so](https://community.shopify.dev/t/unlisted-public-app-is-shopify-billing-api-mandatory-or-can-we-use-stripe/32021), and say customers we already bill directly can stay (read Dec 24, 2026). Not clear: a store we sign up ourselves that then connects the app. Ask Shopify before charging one by Stripe. Stores that don't connect the public app aren't affected.
- **A store Shopify bills:** see the next part.
- **Paid extras** (like records import) aren't built. They'd be a second price in Stripe.

## Stores that pay through Shopify
Built and off. The owner picks one plan on Shopify's own page and it goes on their Shopify bill. Needs PR 187, the public Shopify app and its hub.
Who asks what: `billing` asks `shopify-hub` which shop the store linked, then asks Shopify whether that shop has our plan. Shopify never sees a card from us, and the store can't name a shop itself.

| | Stripe | Shopify |
| --- | --- | --- |
| Paying early | Keeps the free days | The charge starts that day, and the screen says so |
| Payment trouble | 14 days | 14 days from when Shopify drops the plan |
| Canceling | Stripe's page | A button on the billing screen, or removing the app |
| What it costs us | 2.9% + 30¢, plus Stripe's subscription fee | [2.9%](https://shopify.dev/docs/apps/launch/distribution/revenue-share), and a 15% share only above $1 million in lifetime sales |

To turn it on, after Shopify approves the app (each step needs Christian's OK):
1. In Shopify's Partner Dashboard, under the app's pricing: choose Shopify App Pricing and add **one** plan, $79 monthly, **no free trial** (ours already runs, and two would add up). Its handle must be `downtown-stube`, or save the real one as `SHOPIFY_PLAN`. Shopify's guide doesn't say where the handle is set, so check it there.
2. In Shopify's Dev Dashboard, make a Partner API client with **Manage apps** (to see plans) and **View financials** (Shopify requires it to cancel one).
3. In the hub's project, save the secret `HUB_BILLING_KEY`: 32 characters or more, random.
4. In the project that runs `billing`, save `HUB_BILLING_KEY` (the same), `HUB_URL`, `SHOPIFY_PARTNER_ID` (the number in the Partner Dashboard's address), `SHOPIFY_PARTNER_TOKEN`, `SHOPIFY_APP_ID` (numbers) and `SHOPIFY_APP_HANDLE`. With any one missing it stays off. Stripe isn't needed.
5. In the home store, **Settings > Plan and billing**, press **Shopify bills it** next to the store. A store with a plan running can't be moved until that plan ends, so nobody pays twice.

A smaller Shopify plan (the $14 and $29 register plans once planned) doesn't open the whole app.

## Tests
`tests/billing-fn-test.mjs` (the function, with Stripe's own library and a stand-in Stripe) and `tests/billing-test.js` (the screens).
Every call was also checked with Stripe's `stripe-mock`. Nothing has run against a real Stripe account yet, or the real Shopify: its plan checks follow Shopify's guide of Dec 24, 2026 and a stand-in.
