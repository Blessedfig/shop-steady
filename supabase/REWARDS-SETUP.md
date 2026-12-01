# Store rewards: turning it on

The customer app is `app/rewards.html` (live: https://blessedfig.github.io/shop-steady/app/rewards.html).
To see it with sample data and no sign-in, add `?demo` to the address.

## One-time steps (owner, about 10 minutes)
1. **Database.** In Supabase, go to SQL Editor > New query. Paste `supabase/rewards.sql` and press Run. You can run it again safely.
2. **Server function.** Deploy `supabase/functions/rewards` (`supabase functions deploy rewards`). In the function's settings, turn **"Verify JWT with legacy secret" OFF**, because joining happens before sign-in. Deploy `shopify-sync` and `shopify-auth` again too, since both changed.
3. **Shopify access.** In the Shopify app's settings (Dev Dashboard > your app > Versions), add these scopes: `read_customers`, `read_discounts` and `write_discounts`. Under **Protected customer data**, ask for access to customer **email** and **phone**; points are matched by these. Release the version. Then open the Downtown Stube app, go to **Shopify > Reconnect**, and approve.
4. **Emails.** Customers sign in with the same 6-digit email code as staff, so nothing changes in the email template. Open sign-ups can stay **off**, because the rewards function creates each customer's sign-in.
5. **Share the link.** Put the link in your Shopify receipt footer, on Instagram, and on a counter card.

## How it runs on its own
- **Earning:** staff add the customer to the sale in Shopify POS by email or phone, as usual. Every 15 minutes, the Shopify sync matches the order and adds the points. Refunds take points back. If someone joins up to 2 days after buying, that sale still counts.
- **Using a reward:** the customer taps **Use**. The app takes the points and makes a single-use Shopify discount code, such as `FIG-7KQ2M9XP`, good for 60 days. At checkout, staff type it into **POS > Discount**, or scan it with a USB or Bluetooth scanner. When the sale syncs, the code shows as used. If a code runs out unused, the points go back to the customer.
- **Fixing points:** go to **Store rewards > Find a member > Fix points**, and give a reason. Leads can fix up to 200 points; managers and owners can fix up to 5,000.
- **Privacy:** customers are not on the team list, so they can never see staff data. Each customer sees only their own card, points and requests.
