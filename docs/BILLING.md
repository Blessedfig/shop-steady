# How stores pay for the app

One flat monthly fee per store, never per person. Each store code pays once, however many people work there.
The Blessed Fig Tree (the home store) never pays.

**Nothing is switched on.** Until there is a Stripe key and a price, billing answers "off", the app is free, and no trial starts.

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
- **A store Shopify bills:** in the home store, press **Shopify bills it** next to it under Plan and billing, so it isn't charged twice. The Shopify charge itself isn't built here.
- **Paid extras** (like records import) aren't built. They'd be a second price in Stripe.

## Tests
`tests/billing-fn-test.mjs` (the function, with Stripe's own library and a stand-in Stripe) and `tests/billing-test.js` (the screens).
Every call was also checked with Stripe's `stripe-mock`. Nothing has run against a real Stripe account yet.
