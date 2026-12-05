# Turn on Checkout (Shopify sales in the app)

Checkout shows every Shopify POS and online sale in Downtown Stube: money taken, sales tax, discounts, refunds,
cash vs card, sales by hour and each receipt with its items. Payments stay in Shopify POS.

Needs Shopify already connected (app > Shopify > Connect). If Connect comes back "expired", run `supabase/server-access.sql` first. Then:

1. **Database**: Supabase > SQL Editor > New query > paste all of `supabase/checkout.sql` > Run.
2. **Sync function**: Supabase > Edge Functions > `shopify-sync` > replace its code with
   `supabase/functions/shopify-sync/index.ts` > Deploy (or `supabase functions deploy shopify-sync --no-verify-jwt`).
3. **App**: merge the pull request. Open the app > Checkout > Refresh now.

The first sync goes back 59 days to fill in past receipts, a few hundred orders per run (every 5 minutes),
so older days fill in over the first hour. Today shows on the first run.

Customer names on receipts show once the app may read customers (`read_customers`, added with store rewards,
then Shopify > Reconnect). Without it, receipts simply leave the name out.
