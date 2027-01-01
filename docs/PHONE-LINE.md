# Phone order line: the order robot

A phone number people call to have anything ordered in. A cheerful robot answers, says right away that it's a robot,
jokes about being a robot, takes the order, prices it from your title catalog, reads back the fee and deposit, and texts
a deposit link. Once the deposit is paid and the cost is under your limit, the order goes on the vendor's open order by
itself. When it arrives, the caller gets a text, or a short robo-call if they don't do texts.

The app side is **Customers › Phone orders** (Grow area, managers and the owner).

## How a call goes

1. **Greeting (always the same few lines, never made up by the AI).** Every one says "robot" in the first breath.
   It uses no name and no title until the caller says their name or the title (caller ID can be faked). Then a repeat
   caller hears about their last order ("By the way, Dune is waiting for you at the counter").
2. **The conversation (Claude Haiku).** One question at a time, plain words, no tech talk. It collects what they want,
   how many, their name, callback number, budget and when they need it.
3. **Look-up.** It searches your title catalog (and ISBNs read out loud), checks what's on your shelf, picks the best
   vendor (Active account first, in stock, cheapest) and prices it with your special-order margins plus the fee.
   It only says prices the catalog gave it. Not a book, or not in the catalog? "Christian will call you back with a price."
4. **Read-back and save.** It reads the order back and gets a yes. The request lands in Phone orders.
5. **Deposit.** If they said texts are OK, a payment link goes out by text when they hang up (good for 23 hours).
   No cell phone? They pay at the counter and you tap **Paid at the counter**.
6. **Order.** Deposit paid + auto-order on + matched title from an Active vendor + your cost at or under your limit
   → it goes on that vendor's open order, marked with the caller's name. Anything else waits for your **Order it** tap,
   with a note saying why.
7. **It's here.** When Receiving checks the line in (by hand, or automatically from Shopify), the caller hears about it.
8. **Voicemail.** "Talk to a person", complaints, anything it can't do, or if the AI ever hiccups: it takes a
   voicemail, and the transcript becomes a request too.

## What can be fully automatic, and what still needs a person

| Step | Automatic? | Why |
|---|---|---|
| Answer, take the order, price it, read it back | Yes | |
| Deposit link and payment | Yes | Stripe |
| Put it on the vendor's open order in the app | Yes, under your limit | Your rule, your limit |
| In stock on your own shelf | Flags it ("set it aside") | Someone has to pull it |
| **Send** the order to Bookazine, PRH, S&S, Scholastic, Macmillan | One tap | They take orders by their own sites, EDI or email. The app builds the order file; sending stays your tap. |
| Faire | Needs a person | Faire's API is for brands, not retailers buying. Order on faire.com. |
| Amazon | Needs a person | No buying API for a regular account. (Amazon Business has one, but only through approved partners.) |
| Shopify (your stock) | Yes, read-only | Shelf counts come in from Shopify already |
| "It's here" message | Yes | When receiving checks it in |

No stored passwords and no logging into vendor sites for you, by design. The most automatic setup: a weekly
"send the open orders" tap, with the robot filling those orders all week.

## A sample call (medium cheekiness)

> **Robot:** Howdy! You've reached The Blessed Fig Tree's order line. Fair warning: I'm a robot. Christian built me so
> somebody could answer the phone while the humans ring up books. I can't lift a box, but I take a mean order.
> What can I track down for you?
>
> **Caller:** I'm looking for Little House in the Big Woods. Two of them, for my granddaughters. Hardcover.
>
> **Robot:** Lovely choice. I found the hardcover. It's $20.49 each, so $40.98 for two, plus a $6.15 ordering fee.
> The deposit is $23.57, and the rest when you pick them up. Shall I order two?
>
> **Caller:** Yes. Are you a real person?
>
> **Robot:** Nope, all robot. Never read a book in my life, though I've ordered plenty. Who should I put the order under?
>
> **Caller:** Abby Yoder.
>
> **Robot:** Thank you, Abby. Does your phone get text messages? I can text a link to pay the deposit, or you can pay
> at the counter.
>
> **Caller:** We don't have a cell phone. I'll come in.
>
> **Robot:** That works. Two hardcover copies of Little House in the Big Woods, deposit at the counter, and Christian
> orders them once it's in. Is this number the best one to call when they arrive?
>
> **Caller:** Yes.
>
> **Robot:** Perfect. Anything else I can find for you?
>
> **Caller:** No, that's all.
>
> **Robot:** Thanks for calling, Abby. I'll go back to sitting by the phone. Literally. I'm plugged into it. Goodbye!

Next time Abby calls and says her name: "Abby! I remember you, which is either sweet or a little spooky. By the way, Little House in the Big Woods is waiting for you at the counter."

**Cheekiness setting** (Settings tab): Mild (polite, a light joke now and then), Medium (above), Spicy (a robot with a
big ego, jokes in most replies). At every level: it says it's a robot first, admits it whenever asked, and the jokes are
only about itself. Never the caller, their faith, how they live or how they talk. It drops the act if someone is
confused, rushed or upset. **Try the robot** in the app lets you chat with it by typing before you turn the line on.

## Day-off mode (Dec 7 2026)

On the owner's days off the robot protects the day off, kindly. Set it in Phone orders > Settings > Day off, or tap
"I'm off today" at the top of Requests.

- **When it's on:** a regular day of the week (tick your days off), or the "I'm off now" switch through a date
  (blank date: until you switch it back). Uses the store's time zone (America/Chicago by default).
- **What callers hear:** "I'm the order robot... Christian is off today and back tomorrow. Sam is at the counter until 5."
  It still says it's a robot first.
- **What it handles itself:** store hours (as you typed them), how a caller's order is coming along, new orders (the
  usual way, deposit and all).
- **Messages:** everything else becomes a message (who, number, what, when to call back) for **While you were away**.
- **Sales calls** (ads, bulletin boards, listings, card processing): thanked, told the store doesn't buy by phone and
  to send it by mail, filed as "sales call turned away" with nothing to call back. Can be switched off.
- **Your cell rings only for:** a real emergency (fire, flooding, a break-in, the alarm, police, someone hurt), and,
  if you choose, callers you mark "Always ring me" under Callers. The robot tells callers to call 911 first if anyone
  could be in danger. "It's important" is a message marked important, never a ring. Unanswered: an urgent message
  plus an immediate text to your cell. The cell number is owner-only; managers can't read it and callers never hear it.
- **Forwarding your main number:** on a day off you can forward the store's regular phone to the order line (often
  `*72` + number, `*73` to stop; check your carrier).

Database: the new columns are in `supabase/phone.sql` (also in `go-live.sql` and `go-live-everything.sql`); running
it again adds them. Redeploy the `phone-line` function. Tests: `tests/phone-line-test.mjs`,
`tests/phone-line-fn-test.mjs`, `tests/sql/phone-dayoff-test.sql`.

## Setup: what only you can do

1. **Twilio account** (twilio.com). Add a card and buy a local 715 number (Phone Numbers › Buy a number, Voice + SMS).
   On the number's page, under Voice:
   - "A call comes in": Webhook, `https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/phone-line?step=voice`, POST
   - "Call status changes": `https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/phone-line?step=status`, POST
2. **Texting registration (A2P 10DLC).** US carriers require it before a local number can text. In Twilio:
   Messaging › Regulatory compliance. Register as a sole proprietor or your LLC (EIN), describe the use as "order
   updates and payment links to customers who ask for them by phone." Approval takes days to a couple of weeks. Until
   then, leave texts off: everyone gets the short robo-call instead.
3. **Stripe for the store** (dashboard.stripe.com), the store's own account so deposits go to the store's bank. Not the
   Downtown Stube subscription account. Developers › API keys › secret key. Then Developers › Webhooks › Add endpoint:
   `https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/phone-line?step=stripe`, event `checkout.session.completed`.
   Copy its signing secret.
4. **Supabase › Edge Functions › Secrets**, add:
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` (Twilio Console home page)
   - `PHONE_FN_URL` = `https://rtgpxuiwcdfdpnepfnoy.supabase.co/functions/v1/phone-line`
   - `PHONE_STRIPE_KEY`, `PHONE_STRIPE_WEBHOOK_SECRET` (step 3)
   - `ANTHROPIC_API_KEY` is shared with Ask. Add it if it isn't there yet.
5. **Deploy** the `phone-line` function with "Verify JWT" **off** (Twilio and Stripe can't sign in; the function checks
   their signatures itself, and the app steps check you're a manager).
6. **Run** `supabase/phone.sql` (it's also in `go-live.sql`).
7. In the app: **Phone orders › Settings**: type the Twilio number, your fee and deposit, cheekiness, auto-order limit.
   Try it under **Try the robot**, then tick "The robot answers the order line" and call it from your own phone.

Optional secrets: `PHONE_VOICE` (default `Polly.Matthew-Neural`; any Twilio voice name works, e.g.
`Polly.Joanna-Neural`), `PHONE_MODEL` (default `claude-haiku-5-5`, chosen for speed), `PHONE_PAID_URL` (the page
callers land on after paying).

## What it costs (Twilio prices as of Oct 2026, check before buying)

| | Price |
|---|---|
| Local number | $1.15 a month |
| Incoming calls | $0.0085 a minute |
| Speech-to-text | about $0.02 each time the caller speaks |
| Robot voice | well under a cent per call |
| "It's here" robo-call | $0.014 a minute |
| Texts | under a cent each, plus carrier fees and the one-time 10DLC registration (Twilio shows the current amounts) |
| Claude Haiku | about a cent or two per call |
| Stripe | 2.9% + 30¢ per deposit (standard US card rate) |

A typical 3-minute call with 6 back-and-forths is about **15 to 20 cents** all in. 100 calls a month is roughly $20,
plus the $1.15 number.

## Fees, deposits and taxes

- Default fee: 15% of the price or $5, whichever is more. Default deposit: half, at least $10. Change both in Settings;
  the screen shows examples as you type.
- Items are priced with your special-order margin tiers (same as Customer wants and Special orders), then the fee.
- Wisconsin sales tax generally applies to charges that are part of selling taxable goods, so ring the fee up with the
  item at pickup. Confirm with your accountant.
- Stripe deposits are money in, tied to a customer's order. Record them as customer deposits, then the sale at pickup.

## The honest bits

- It says it's automated at the start of every call and whenever asked. Some states require that of AI callers, and
  it's the right thing for a business that runs on trust.
- Calls are not recorded. The words are written down so you can read a call back. Voicemails are recorded by Twilio.
- Texts go only to people who said yes on the call. "Callers" lets you edit notes or **Forget** someone completely.
- The privacy notice (privacy.html) now lists the phone line, Twilio and Stripe.
