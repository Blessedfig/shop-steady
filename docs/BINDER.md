# The paper binder and "Keep your hands in"

Christian, Dec 10 2026: automation frees hours but loosens your grip on how the store works underneath, and if the
app or a connected system goes haywire, the owner or a new person "is going to be very lost". He wants a paper
disaster plan, like the business binder his mom kept: papers, vendors and how to reach them, contacts, top customers,
something you can hand to an analog person.

## What was built

**#/binder (Settings, This store; manager and owner).** Says when the binder was last printed and flags it after 31
days. Lists what to fill in first (logins with no "where it's kept", vendors with no phone or email, empty open or
close list, safety plan gaps, no successor). Prints two copies:

| Section | Store copy | Owner copy |
|---|---|---|
| If something breaks: internet, Shopify, card reader, power, this app, vendor site, locked out, email | ✓ | ✓ |
| Who to call (911 address, police, team, accountant, insurance, lawyer, locksmith, bills, blanks to fill in by pen) | ✓ | ✓ |
| Logins and where they live (Keys and access): where, never the password | ✓ | ✓ |
| Ringing up and counting on Shopify alone, and on paper | ✓ | ✓ |
| Opening and closing lists | ✓ | ✓ |
| Ordering by hand, every vendor (contact, site, terms, lead time) | ✓ | ✓ |
| What the app did by itself, and the by-hand way (11 automations) | ✓ | ✓ |
| Owner duties by hand (tax and filing calendar) | ✓ | ✓ |
| Emergency plan (the one page from #/safetyprint) | ✓ | ✓ |
| Business details (EIN, permit, SAN) and which papers you have, with a pocket for photocopies | | ✓ |
| Top customers (0, 25, 50, 100 or 250; by Shopify spend, then open orders) | | ✓ |
| If the owner can't run the store (successor, will, papers, kit) | | ✓ |
| Blank forms: sales log, order log, special-order slips, time sheet, wants | ✓ | ✓ |

Every sheet carries "printed YYYY-MM-DD". Printing logs the date. The owner copy warns on the cover: locked away,
shred the old one.

**#/handson "Keep your hands in" (Grow, Plan ahead).** An honest note on the crutch effect, with sources. A
freed-hours plan: the measured number from Time back, or a guess, split across six jobs (floor, people, growth, town,
the big picture, home), with the unplanned hours shown. Ten manual-day drills (5 hands-on, 5 thinking), the most
overdue one each month. A drill can log "this was out of date in the binder", which shows on #/binder until the next
print. Questions for a business that runs steady.

**Reminders.** The binder shows in the needs list when it's never been printed (owner) or older than 31 days. A drill
shows when none has been done in 30 days.

**Lessons.** `paperplan` (official sources: Ready.gov continuity plan, Shopify offline help) and `handsin` (Arthur et al.
1998 skill-decay meta-analysis; Casner et al. 2014 pilots on automation; Bainbridge 1983). Evidence topic 28 `continuity`.

## Rules kept

- No password is ever printed. Keys and access refuses them, and any line that looks like one is dropped again at print.
- Customers, business numbers and the succession plan only go in the owner copy. A manager gets the store copy.
- Data lives in `handmoney[site].binder`, which is already private to the manager and owner. No new SQL.
- Business details are read with purpose "paper binder", so the owner's read log shows each print.

## Open (Christian's call)

- **Mailing it.** Not built. A print-and-mail API (Lob: about $1.07 a first-class letter plus about $0.10 a page,
  no monthly fee on its developer tier, checked Dec 10 2026) could post the store copy home each month. It would send
  the owner copy's customer list to another company, so the recommendation is: mail only the store copy, if at all.
- Turn on Shopify offline card payments (Point of Sale, Checkout, "Allow offline payments") and set the limits.
- Fill in the gaps the binder lists, print both copies, and put the owner copy somewhere locked.
