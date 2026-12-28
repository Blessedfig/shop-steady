# The grade: how close the app is to A+

Christian, Dec 10 2026: "we might be a D+ right now, and we need an A+ product."
His success test: "If it can be ran by anyone coming in, we succeed."

Every bot round is graded with this rubric, and every round's log entry reports the grade and the top 3
things holding it back. Fixes are ranked by how much grade they buy, ahead of new features.

## Inputs (from each round's bot reports)
- **Alone**: share of bots who answer yes to "Could I run the store alone after this week?"
- **Blockers**: distinct steps where a bot had to give up (BLOCKER notes), merged across bots.
- **Data loss**: anything typed or saved that disappeared or could not be found again (yes/no).
- **Score**: average of the five 1-10 scores (intuitive, teaches by doing, feels good, never a dead end,
  trustworthy with my data) over all bots. **Floor**: the lowest single bot's average.

## Grades (the grade is the lowest one every line allows)
| Grade | Alone | Blockers | Data loss | Score | Floor |
|---|---|---|---|---|---|
| A+ | every bot | 0 | none | 9.3+ | 8.5+ |
| A  | 90%+ | 0 | none | 9.0+ | 8+ |
| B  | 60%+ | 1 or fewer | none | 8.0+ | 7+ |
| C  | 30%+ | 3 or fewer | none | 7.0+ | 6+ |
| D  | any | any | any | 5.5+ | any |
| F  | below D | | | | |

Plus or minus inside a grade: score in the top third of that grade's band is +, bottom third is -.
A round with data loss can't grade above D.

## Rounds
| Round | Bots | Alone | Blockers | Data loss | Score | Grade | Holding it back |
|---|---|---|---|---|---|---|---|
| Dec 10 round 4 (before fixes) | 8 | 1 of 8 | 4 (opening alone: key and alarm; returns rule; customer at closing; checks needed a manager) | yes (order wiped by a reload; saved order not findable) | 6.5 | D+ | 1. The owner's know-how isn't in the app (key, alarm, returns, closing). 2. Working alone isn't supported (checks need a manager watching). 3. Trust: saved orders hard to see, one lost on reload. |
| Dec 10 round 5 (after round 4 fixes) | 8 new | 0 of 8 | 2 (opening alone: test owner never filled the card; customer at closing had no words) | partly (a What-ifs pass not kept; test driver clock jumped back on a new device) | 6.2 | D | 1. Owner know-how still blank (owners now get asked to fill Opening alone). 2. Over-limit decisions dead-ended at "ask the owner". 3. Small trust gaps: restore didn't say what came back, decisions not visible afterward. |
| Dec 10 round 6 (after round 5 fixes) | 8 new | 0 of 8 | 6 (each bot's new surprise: lockbox fails, late order lookup, split payment, wrong change, nosebleed, restroom, alarm won't arm, age/content request) | no (clock-in rejections were the test's fake clock vs the server) | 5.9 | D- | 1. Unwritten odd moments: every new surprise had no answer (fixed as a pattern: starter answers + a safe line + one-tap send). 2. Walls of research text before quizzes. 3. Delivery lines show barcodes, not titles. |
| Dec 11 round 7 (after round 6 fixes) | 8 new | 0 of 8 | 5 (lost child, suspected theft, check payment, pickup for a friend, used-book seller had no answer) | yes: a refused clock time wiped every checklist tick made with it (now fixed) | 5.9 | D- | 1. Data trust: clock-in looked saved, then vanished, and ticks went with it (fixed: ticks kept, plain message). 2. Unwritten odd moments still the biggest gap (7 more starter rules). 3. Needed-by had no Tomorrow or weekday, so Saturday orders saved the wrong date (fixed). |
| Dec 11 round 8 (after round 7 fixes) | 8 new | 2 of 8 | 8 (holds, tax-exempt school, gift wrap, declined card, odd change, filming, donation ask, someone making a teen uncomfortable) | no | 6.8 | D+ | 1. Everyday asks still unwritten (7 more starter rules + a word box on Need a decision?). 2. Numbers help: a make-change helper on Ring up a sale. 3. "By Saturday" on a Friday: Tomorrow now shows its weekday. |
| Dec 12 round 9 (after round 8 fixes) | 6 new | 0 of 6 | 5 (customer feels faint, child broke a mug, tag vs register price, gift card balance, other store's coupon) | no | 6.9 (floor 6.8) | D+ | 1. Unwritten moments still dead ends (5 starters + a search that never comes up empty, council-backed). 2. Week plan doesn't tick from real work (Day 2 stays 1 of 4). 3. Saved order says "needed today" for a Saturday date. |
| Dec 13 round 10 (after round 9 fixes) | 6 new | 0 of 6 | 6 (phone left behind, Amazon return, dog, complaint about a displayed book, window flyer, old receipt copy) | reported, unconfirmed (a cent off on count-out, a phone number cleared, one order's deposit/date) | 6.6 (floor 6.2) | D | 1. Data-trust reports to reproduce and fix. 2. Still unwritten everyday moments. 3. Refund screen contradicted itself (fixed, council-backed). |
| Dec 13 round 11 (after round 10 fixes) | 6 new | 1 of 6 (partly) | 6 (cash-on-delivery driver, book club discount, job applicant, complaint about staff, phone charging, Facebook stock question) | reported, unconfirmed (a +1 lost on fast reload, a no-name note not found) | 7.3 (floor 6.4) | D+ | 1. Surprise-box count buttons shift under the finger and the total is unclear. 2. More unwritten everyday moments. 3. Owner-needed count misses most routes to the owner. |
| Dec 14 round 12 (after round 11 fixes) | 6 new | 2 of 6 (both "almost") | 4 (card reader dies mid-sale, unpriced item with no barcode, regular asks to pay next week, gift return no receipt had no final answer) | reported: sender name looked lost (4 of 6; kept, but asked twice), one order's needed-by not shown, one What-ifs result not counted | 6.8 (floor 6.4) | D | 1. Typed info that looks lost (sender asked twice: fixed; needed-by and What-ifs result to reproduce). 2. Contradicting rules (card reader, lockbox text, where saved orders live). 3. Need a decision? is 44 buttons and its answers lack exact words to say. |
| Dec 17 owner round (5 owner bots, not new hires) | 5 owners | n/a (owner question: 0 of 5 would use it for everything; 5 of 5 would use checklists or decision cards) | n/a | none confirmed (store type and name reports were the test driver) | 5.2 (floor 4.4) | F (owner side) | 1. Nothing is inventory without Shopify. 2. Bookstore leftovers for other kinds of business. 3. Money facts in two places (mileage fixed). |
| Dec 19 round 13 (zv82-86 staff + zv87 owner) | 5 new staff | 1 of 5 ("yes, barely") | 2 (upstairs guest's package; $2 bill and Canadian coins) | yes: a saved request's deposit and needed-by date were dropped when it became a special order (fixed same day) | 7.2 (floor 7.0); owner 4.2 | D+ | 1. Deposit lost request -> special order (fixed, v185). 2. No steps to ring a deposit on the register (2 bots). 3. When nothing matches, "Something else" gives the nearest rule instead of "no rule yet, ask"; asks not confirmed/counted. |
| Dec 19 round 14 re-test (after round 13 fixes) | 3 new | 0 of 3 | 2 (a saved request can't be handed over or take a late deposit: 3 of 3; card + card split) | no | 6.9 (floor 6.2) | D+ | 1. Saved requests had no staff actions (fixed v188). 2. Card + card split had no steps. 3. Scorecard said "What-ifs not tried" after 5 of 5 (zv90, check). |
