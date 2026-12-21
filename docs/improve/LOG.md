# Improvement passes: log

Newest first. One entry per run: date, item, what changed, tests run, anything unsure.

## 2026-12-09, run 3 (9:43 PM Central, Dec 8 local)
- Item 1: merged PR 109 (bot-playtest fixes). That also brings in PRs 106, 107 (data-loss fixes, includes PR 90),
  108 (comic stills, 3 tutorials, Learn this coverage; includes 86, 104, 105). Clean merge, no conflicts (the other
  threads had already resolved them against this branch). Offline cache v131.
- Tests on the combined branch:
  - sql-apply: both passes clean.
  - e2e-smoke: 1104 screen checks, 0 failed.
  - Playtest regressions (fixes-test, database seeded "lived"): all passed.
  - Data-safety: engine 0 of 18 failed, staff 0 of 7, photos passed.
  - Also pass: sw-shell (181 offline files), why-notes, golive, backing (110 tutorials, none unbacked), sitcom.
- Unsure:
  - engine-test logs one page error ("receiving.filter is not a function"). It comes from the test's own generic add() turning an
    empty `receiving` list into an object, not from the app; it didn't fail any check.
  - staff-test needs a fresh database (`db.sh`) when run after other data-safety tests.
- How to run the database tests: `PG_MODULE=<dir>/node_modules/pg`, `bash tests/data-safety/db.sh`, then each test; for fixes-test, seed a
  `pt_fix` copy with `tests/playtest/seed.js lived` (see tests/playtest/PLAYBOOK.md).
- Next run: PR 84.

## 2026-12-08, run 2 (1:43 PM Central)
- Item 1, slice 1: merged PRs 79, 80, 81, 82, 83 into this branch, in order.
- How the clashes were settled:
  - `app/sw.js`: highest cache number, file list = both sides joined, stray cache names dropped; bumped to v127.
  - `app/index.html`: PR 82's core-first page kept. New modules (golive.js, stock-data.js, connectai.js, connectai-data.js) went into `app/later.js`.
  - `site-check.yml`: test lists joined.
  - One-paste SQL: parts are now setup-status, push and ai-connect, in that order; `go-live-everything.sql` rebuilt.
  - PR 79 deletes `deploy-functions.yml`, so PR 83's `store-mcp` no-verify flag moved into `go-live.yml`.
  - `areas.js`: Learn tab (PR 82) plus golive (79), storeway (82) and connectai (83) in Settings; "Why the app is built this way" (81) sits under Learn > Why it works.
  - `styles.css`: PR 82's phone header kept, plus PR 80's bottom padding.
  - `prompts.json`: merged picture by picture; storyboard paths follow PR 82's move to `_art/sets`.
- Tests on the combined branch:
  - sql-apply: both passes clean, all SQL checks.
  - e2e-smoke: 1096 screen checks, 0 failed.
  - Also pass: sw-shell (174 offline files, 0 problems), why-notes, golive, fade-refresh, connectai, why, guides (29 guides x 4 roles), sitcom, backing.
- Unsure: no phone screenshot taken this run (smoke test covers every screen at phone size). The original PRs 79-83 stay open until merge day; close them after this one merges.
- Next run: slice 84-88.

## 2026-12-08, run 1 (9:43 PM Central, Dec 7 local)
- Item 2a (Christian asked for it that evening, so it went ahead of item 1): mapped all 120 story cards from his Dec 7 talks
  to the lesson, course or screen each should appear in, and to the evidence round that backs or contradicts it.
  14 LOCKED cards are listed as private only. 3 riffs with no card yet (heating and neighbors, what we carry, call-out posts)
  are listed with a next step. File: the private project-files folder (`improve/christian-lessons-map.md`; kept out of this public repo). Docs only; no app change.
- Self-check: every card in the source file appears once (120 rows); no staff names or family details in the map.
- Next run: item 1 (merge-day bundle), first slice PRs 79-83.

## 2026-12-08 (setup)
- Set up the loop: `LOOP.md` (how each run works), `BACKLOG.md` (ranked list, 19 items, item 2 added the same evening at Christian's ask), this log.
- Found while building the backlog: 24 open PRs (79-102) are each clean against `main` and green, but they overlap
  heavily (17 touch `app/sw.js`, 15 `app/index.html`, 15 `app/why-data.js`, 18 `site-check.yml`), so they will
  conflict with each other on merge day. That is item 1.
- Fast checks on `main`: why-test, why-notes-test (129 screens x 4 levels), guides-test (28 guides x 4 roles),
  sitcom-test all pass.

## 2026-12-09 (merge day, at Christian's "yes")
- Folded every open app PR into this batch: 79-102, 104-110, 113, 117-120 (dependabot PRs left alone). Repaired the
  data files that auto-merge broke (why, learn, backroom, evidence, facts) and checked every JS file parses after each merge.
- Christian asked to stop signing in every time: added "Stay signed in on this device" (Sign-in safety, on by default).
  Shared devices (store mode, or marked shared) keep the 12-hour sign-out and the PIN clock. tests/stay-signed-in-test.js.
- Lit Window icon links carry `?v=lit` so phones fetch the new picture. Offline cache v134.
- Checks: sql-apply clean twice; e2e 1320 screen checks 0 failed; a11y 26 pages ok; 55 feature tests; data-safety
  engine/staff/photos/every-form; playtest regressions; prettier, eslint, SQL lint clean. future-test updated for
  gem-first lessons (numbers sit under Tell me more).

## 2026-12-09 run 4 (1:43 PM)
- Item 6, early-access note: Payroll, Paid pay runs and Timesheets show the owner a calm "nightly backups aren't
  running yet, keep your own copy" card (with a link to Sign-in safety) until the last backup is under 36 hours old.
  Hidden for managers, the sample store, and when the database can't tell yet. Asks `safekeep_status` at most every
  10 minutes. tests/early-access-test.js (8 checks) in site-check; e2e 1344 checks 0 failed; data-safety staff and
  every-form pass. Offline cache v138.

## 2026-12-09 run 5 (9:43 PM)
- Refresh: folded PRs 121 (Calm Today), 124 (Price a stack), 125 (Stay safe lessons, one-page emergency plan) into
  the batch; sw SHELL unioned; all 70+ feature tests pass. Offline cache v142.
- Item 4: audited all 135 screens a person can open. Every one already had its one-line why; 28 lacked the "?" help
  line and 17 working screens offered no lesson. Added the help lines and Learn-this links (existing lessons only:
  e.g. used books -> Buying used books, turnover -> sweep/restroom/sick cleanup, store rules -> One voice).
  New tests/help-coverage-test.js keeps it that way for every future screen. e2e 1360 checks 0 failed.

## 2026-12-10 (between runs)
- Folded PR 128 (phone check run: store mode asks before locking, no fake loss with no sales, no stray "null",
  Bluetooth scanner on Order a book, Customer wants a book keeps its place); its leftovers went to backlog 2.5.
  checkrun-test, playtest fixes-test, every feature test and e2e (1360 checks) pass. Offline cache v143.


## 2026-12-10 (beginner blockers, three bot rounds)
- Christian: do all the bot-test fixes now, rerun with new variants each time, several bots at once, skip a stuck bot
  past the step and log it. Round 1 fixes, then 4 variants (zv1-4), fixes, then 4 fresh variants (zv5-8), fixes.
  Averages went up (never a dead end 3 -> 4.5, intuitive 5 -> 6.3); every bot still said "not alone yet" (alarm code,
  unwritten store rules, Ask not connected). New tests/beginner-fixes-test.js (in site check). Offline cache v148.

## 2026-12-10 1:43 PM run
- Bot round 3 leftover: a sync redraw now keeps unsaved picks in dropdowns too (Team voice "Question" came back as "Idea"). beginner-fixes-test covers it; e2e 1400 checks pass. Offline cache v149.

## Dec 10, evening: the owner's answers (returns, big bills) and a sturdier Ask
- Returns starter rule now follows a working owner's habit: like new or unopened within 30 days is a full refund, longer or read is store credit (referee-data, knowhow-data).
- Big bills: ask for something smaller or a card first (the morning drawer is short on change), then make it work and check $50/$100 (Ask how-to + Ring up a sale "Stuck?").
- Ask edge function: answers from store rules and know-how first, then the app's own answers (sent as appHelp), then general practice; numbered steps; never invents codes. A missing store rule ends in "GAP: topic", which the app adds to the owner's Teach your store list. sw v150.

## Dec 10, late: rounds 4 and 5 of the bot playtest (16 new people) and the A+ bar
- Christian: "we might be a D+ right now, and we need an A+ product." Rubric in docs/improve/GRADE.md; every round now reports its grade.
- Round 4 graded D+, round 5 D. Fixes for both are in this batch (see GRADE.md "Holding it back"), each with a check in tests/beginner-fixes-test.js. sw v152.
- Test driver: the persona clock now keeps running across reopen/new device (it jumped back, which made punches look like the future).

## Dec 11 – round 7 (zv33-40), grade D-
- All 8 lost clock-ins; the test clock ran ahead of the server, but it showed a real fault: when the server refuses a clock time, sync put back the whole shift record and wiped every checklist tick made with it. Now only the clock times are put back, other changes are kept and resent, and the message says the device clock looks wrong (tests/playtest/fixes-test.js #9). Playtest databases widen the punch window so persona clocks work.
- Seven starter rules + Need a decision? tiles: lost child, theft, register/tablet down, checks, pickup for a friend, used-book sellers, website returns. Ask routes those questions to them; #/away/<id> opens one directly.
- Needed-by: Tomorrow plus "By Sat 12" day buttons. Customer pickup always lists saved requests. Save toast names the deposit (or "no deposit") and where to find it. Ask, when not switched on, puts the question on the owner's list. Menu "Safety" renamed "Sign-in safety". Linked logins aren't told to "tap your PIN".

## Dec 11 – round 8 (zv41-48), grade D+ (avg 6.8, 2 of 8 alone; up from D-)
- Starter rules + tiles: someone making staff uncomfortable, holds, declined card, tax-exempt groups (S-211), gift wrap/receipt, filming, donation asks. Ask routes them; a word box narrows the 33 situations.
- Ring up a sale: "Work out the change" helper (change, which bills/coins, count-back words). Declined-card line has words to say.
- Needed-by "Tomorrow (Sat 12)". Register course subtitle no longer promises returns/gift cards. Closing step: "Clock out (on your phone after you lock up is fine)".

## Dec 11 9:43 PM pass – delivery check-in names its lines
- Round 2-8 bots: surprise-box lines showed only barcodes, so "+ damaged" was a guess, and the sender typed first vanished. An unknown barcode now asks for "Title on the cover"; known titles show the barcode underneath; "Who is it from?" stays editable on the check-in (beginner-fixes-test §2). sw v157.

## Dec 11 morning – Christian's answers + round 8 leftovers
- House rules from Christian: no gift wrap (pack breakables), declined twice = key in / cash / hold, short holds with a reminder, odd change explained + protect small bills, tax-exempt S-211 steps (fallback: ring with tax, owner refunds within 90 days).
- Drawer count-out: a small difference asks once to recount and offers a note (kept on the shift history).
- Scorecard no longer scores questions the app had no answer for; "Send to the owner" says it was sent and where the answer shows. sw v160.

## Dec 11 – PR 133 folded in
- Buying budget (Christian: "I need a working reordering budget on my app") fast-forwarded into PR 103 (head 3d43172, sw v163). buybudget-test, beginner-fixes, help-coverage, sw-shell, checkall pass. After merge: close PR 133 as merged-into-103.

## Dec 11 1:43 PM pass – "wordless buttons" were the test driver
- Rounds 4-8 bots reported paid-out/drop buttons and Home tiles with "(no words)". Those are real labeled buttons inside closed sections (Paid out, Drop, More); the driver listed hidden elements with empty innerText. Driver now skips anything inside a closed <details> or not rendered; Home lookall shows 0 wordless controls. Not an app change.

## Dec 11 9:43 PM pass – saved request keeps a "Tell the owner now"
- Round 8: "tap I need the owner once it is saved" vanished when the form cleared, so bots retyped the order. After saving, a card repeats the details (item, name, phone, needed-by, deposit) with one tap to tell the owner (Needed today). beginner-fixes-test §11; sw v164.

## Dec 12: Store Sim game (Christian picked "A store-sim game inside the app")
- New app/storesim.js, #/sim (People > Training and files, and linked from Practice rooms). Five pretend days that unlock with 2 stars: A quiet Tuesday, Saturday rush, Holiday week, The owner is away (owner calls cost points), Owner for a day (50% margin, prepay vendors).
- Events: sales where you type the change (uses the real change helper), odd amounts, big bills, and choices checked against the store's own rules (Store rules first, else the starter rule). Feedback shows the rule; the results card links missed rules to Need a decision?.
- Made-up money, fresh mix each play, best scores kept on the device only (localStorage ss-sim); no store data changes. Test: tests/storesim-test.js. sw v165.

## Dec 12, 1:43 PM pass (first evidence + council pass)
- Proposal: when Ask has no answer (bot round 8: "the customer is standing there; a 'what to tell them meanwhile' line would help"), show "If a customer is waiting, say:" with a safe line, plus an optional name-and-number box that saves a call back for the owner.
- Evidence: Maister 1985 (unexplained waits feel longer), Katz & Martin 1989; indirect, plus the bot report.
- Council (Claude reviewer; other AIs not reached this pass) + referee: build, with changes: "as soon as I can" not "today", label it for when a customer is waiting, contact optional. Built that way (ask.js holdLine + A.SAFE_SAY, away.js uses the same line). Test: beginner-fixes §12. sw v166.

## Dec 12 evening: round 9 (zv49-54) + council-backed fix
- Round 9 grade D+ (avg 6.9, floor 6.8 up from 6.2, 0/6 alone). 5 of 6 surprises had no store answer. Summary in project files (playtest-dec12-round9).
- Proposal: five starter situations (customer feels faint, customer broke something, tag vs register price, gift card balance, other store's coupon/price match), plus a forgiving search on Need a decision? (everyday words per button) that never comes up empty: health words get "safety first, 911 if unsure", money words get the limits + check-with-owner line, anything else the check-with-owner line and where to send it.
- Evidence: the round's dead ends; lay first-aid practice (life safety first, call 911 if unsure); job aids for rare tasks under stress (indirect).
- Council (Claude reviewer; others not reached) + referee: build with changes (faint: don't make them stand, water only if alert; honour the lower tag price, not tied to the discount limit; gift card fallback; synonyms per button; retest with new surprises). Built that way. Starters need the owner's confirm. Test: beginner-fixes §13. sw v167.
- Next pass (same evening): saved special order button said "Tell the owner now (needed today)"; 4 of 6 round 9 bots read it as the order's date. Council (Claude reviewer) + referee: drop "(needed today)", add a line that says what the tap does and whether it's needed (needed within 3 days: do it; else not needed). Built. Also round 9's "Day 2 stays 1 of 4" checked against the bot databases: open and close checklists did tick their tasks (2 of 4); the other two are the course and the Closing Time room, so not a bug.
- Christian (Dec 12): "let's give commands on what to do": the five new starters rewritten as numbered, do-this steps.

## Dec 12, 9:43 PM pass
- Round 9: "the sender I typed was blank on the next screen" (4 of 6). Checked: the value does carry over; the first field had no visible label (placeholder only), so it couldn't be found by its words and disappeared on typing.
- Evidence: WCAG 3.3.2 (Labels or Instructions), NN/g on placeholders as labels. Council (Claude reviewer) + referee: build; keep the carry-over (already there). Built: visible label "Who is it from? (name on the label or packing slip)", example placeholder. Test: beginner-fixes §14. sw v171.

## Dec 13 morning: round 10 (zv55-60) + council-backed fix (Christian: "Ok, continue")
- Grade D (avg 6.6, floor 6.2, 0/6 alone); data-trust reports pull it down (to reproduce next). Summary in project files (playtest-dec13-round10).
- Proposal: the refund screen asks "Did they buy it here?" first (somewhere else = a kind, firm no, with words to say), and the amount check follows the helper ("Yes, as store credit (not cash)" / "refund it the way they paid"), never a bare "Yes, go ahead" for refunds.
- Evidence: the bot's wrong cash "yes" for an Amazon book; return-fraud guidance (refunds for goods never sold); one screen shouldn't give two answers.
- Council (Claude reviewer; others not reached) + referee: build with changes: "Not sure" isn't lumped with Yes (check our sticker or the register's sales, else treat as no receipt or ask the owner); whether the store ever takes outside books is the owner's call (the no says "unless the owner's rule says so"). Built. Tests: beginner-fixes §15, referee-test wording. sw v172.

## Dec 13, 1:43 PM pass
- Reproduced round 10's "21.49 came back as 21.48": a mouse wheel over a focused number box steps its value in Chromium. Real on laptops/tablets with a mouse or trackpad.
- Evidence: known browser behaviour; money fields must not change unseen. Council (Claude reviewer) + referee: build the app-wide blur-on-wheel fix now; switching money boxes to text+decimal keyboard is the fuller fix for later. Built in shell.js. Test: beginner-fixes §16 (fails without the fix). sw v173.
- Still to check from round 10: phone number cleared after "Find it" (wantbook), one order's deposit/date lost, rapid checklist ticks lost.

## Dec 13 PM: round 11 + four parallel fixer agents (sw v174)
- Round 11 bots zv61-66: grade D+ (avg 7.3, floor 6.4, 1 of 6 partly alone, 6 blockers, data loss reported but unconfirmed). Summary in project files (playtest-dec13-round11).
- Christian: "Multiple agents! Have them well versed in this." Wrote a briefing (goals, rules, tests, findings) every fixer read first; four agents worked in separate worktrees, merged here.
- Council (run 7, one fresh Claude subagent; other AIs not reached) ranked C, A, E, B, D and backed all, D as "fix keys and option lengths first".
- C: six starter answers (cash-on-delivery driver, group discount, job applicant with name/phone box, complaint about a coworker, phone charging / items behind the counter, Facebook or website stock question). Every unconfirmed rule answer now says "Starter answer: the owner confirms or changes it in Store rules." Test starters11.
- A: check-in lines: +1 and + damaged 48px with a gap, "− 1" at the far end with its space reserved, plain counts ("2 copies: 1 good, 1 damaged"), running total, in-page warning at 0 copies, "Checked in: N copies. Edit count", each tap re-finds the current saved line (likely cause of the lost +1). Test surprisebox11.
- E: Ask always shows "Looking…", then an answer or, after 8 s / error / off, the owner's-list line + hold line; first tap no longer eaten by a sync redraw; owner boxes take 1000 characters with a counter near the end. Test askstate11.
- B + D: "Times the owner was needed" counts every route once per question a day; What-ifs: each choice has its own reason, wrong options as long and believable as the right one, choices stay visible with "Your pick" / "Best answer". Test whatifs11.
- Next: round 12 (zv67+) to check the grade moves; Ask doesn't yet route the six new topics; the Need a decision? list is long on phones (43 buttons).

## Dec 14 (Sun 9:43 PM pass): round 12 + sender shown as text (sw v177)
- Round 12 bots zv67-72 (wheelchair/tablet, colorblind student, Polish-English, tired nurse landscape, autistic iPad mini, hard-of-hearing big text): grade D, avg 6.8, floor 6.4, 2 of 6 "almost" alone, 4 blockers (card reader dies, unpriced item, pay next week, no-receipt gift return had no final answer). Round 11's six new answers were not hit as blockers.
- Picked: 4 of 6 said the sender name typed on "A box nobody expected?" was lost. Reproduced with the driver: it is kept, but the next screen asks the same labelled question again, which reads as "it forgot".
- Evidence: NN/g heuristics (don't ask twice, show what was saved); evidence base: feedback that says what happened.
- Council (run-2026-12-14-loop, one fresh Claude subagent; other AIs not reached): BUILD, small, ~80% helps.
- Built: started box shows "From: Ingram" + Change (field opens on tap); no name shows "From: not written yet" + "Add who it's from". Test fromline12; beginner-fixes lines 63 and 342 updated to the new wording.
- Next candidates: reproduce zv68 needed-by not shown on a saved order and zv70 What-ifs result not counted; one card-reader answer everywhere; exact words to say on each Need a decision? answer.

## Dec 14 (Mon 1:43 PM pass): one place to find a saved order (sw v178)
- Used round 12. Checked zv68's "needed-by date lost": reproduced the flow (By Sat, lookup down, $5, save); the date and deposit are saved and shown. Not a bug; not built.
- Picked: 4 of 6 round 12 bots (and round 11) said the order screen says saved requests "wait under Customer wants" while the save message says "Customer pickup (Saved requests)". Both list them; Customer pickup is where staff go when the customer comes back.
- Evidence: NN/g heuristic 4 (consistency); bots: "I don't know which one is real".
- Council (run-2026-12-14-loop r2, one fresh Claude subagent; other AIs not reached): BUILD, ~90%.
- Built: order screen now says "Find it again under Customer pickup (Saved requests)" with a link. Test savedwhere12 (both lines match, date + deposit saved, listed under pickup).

## Dec 17: owner round (Christian's ask) + one mileage rate (sw v180)
- Christian: run the improvement bots as downtown owners who improve the system through day-to-day pragmatism: a former PhD accountant who runs an antique store, three common downtown businesses, another bookstore. Bots zv77-81 (antique, coffee shop, hair salon, hardware + gift, bookstore). Owner side avg 5.2 (floor 4.4), far below the staff side; trust scores 3-6.
- Merged main first (used books #95, one-off items #149) into this branch.
- Picked: the accountant found the same miles valued at 70 cents (mileage log, its CSV, tax summary) and 72.5 cents (Tax year page). Verified in code: the log used a stored rate defaulting to 2025's 70 cents.
- Evidence: a money fact in two places drifts (her change #3, "one place for each money fact"); IRS 2026 standard rate 72.5 cents (already in the yearly table).
- Council (run-2026-12-17-loop, one fresh Claude subagent; other AIs not reached): BUILD, ~90%.
- Built: A.mileRate(year) = the owner's own rate for that year, else the IRS table; mileage log, tax summary, export and Tax year page all use it; the log names which ("the IRS rate for 2026" / "your rate for 2026") and shows 72.5¢ unrounded. Test milerate17.
- Scope ideas (products without Shopify, store-type wording, renters, shift templates, lot cost split, bookstore buying) went to the ideas list for his pick.

## Dec 17 (Thu) 1:43 PM pass: pickup shows the deposit and the amount to collect
- Proposal: Customer pickup shows "Collect $22.00 · they paid a $6.00 deposit, total $28.00"; the Picked up message leads with the amount; a "Picked up" note stays on screen with it.
- Evidence: owner round (zv81, bookstore owner): the pickup card showed $28.00 but not the $6 already paid, so staff would charge twice. Recognition over recall (Nielsen #6): put the number at the point of action.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES. All five changes built: max(0, price − paid), overpaid shows a refund amount, missing deposit = "no deposit", one shared helper for card, note and toast, amount stays on screen.
- Built: app/frontdesk.js due() + A.pickupDue; test tests/pickupdue17-test.js (CI); sw v181. Also merged main (#151 website comic still).

## Dec 17 (Thu) 9:43 PM pass: no stray "null" on any screen
- Proposal: remove the word "null" shown under Quick start step 3 (3 of 5 owner bots saw it on the first-run screen); a sweep of every screen found it on Shelf count and Store trial notes too. Add a check so it can't come back.
- Evidence: owner round zv77-81; first-run impressions + "feel finished and calm" (FEEL principle, trial target "first useful result"); visible developer leftovers lower trust (Fogg web credibility; Nielsen #8).
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: fix the pattern with a shared helper, sweep visible text only with an allow list, cover empty stores not only demo data, keep it fast.
- Built: shell.js A.add(el, ...parts) skips empty parts (native append printed null); used in start.js, shelf.js, trial.js. Test tests/nostraynull17-test.js sweeps all 179 screens + 5 quick start steps in the demo AND an empty new store (~11 s; fails on the old code). sw v182.

## Dec 18 (Fri) 1:43 PM pass: Tax year says when stock bought counts as a cost
- Proposal: with no shelf value (no Shopify, no count), cost of goods = every dollar of stock bought, so the headline shows a loss. Say so next to the numbers and lead to the box that fixes it; the math is unchanged.
- Evidence: owner round (antique owner, former PhD accountant; hardware owner, both without Shopify). IRS Pub 334 / Schedule C Part III: COGS = start + purchases − end. Nielsen #1/#9.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: shorter profit tag, Set aside for tax gets the caveat too, note leads with the action, link focuses the box, note goes once values are in.
- Built: books.js overview: warn note "Type a rough Dec 31 shelf value…" (then "Now type the Jan 1 shelf value (0 if you opened this year)", since the formula needs both), link focuses the right box; stats renamed "Stock bought (no shelf count yet)", "Estimated profit (low until you add shelf value)", "Set aside for tax (likely low…)"; plain loss line hidden in this case. Test noshelf18 (CI). sw v183.

## Dec 18 (Fri) 9:43 PM pass: one card-reader answer
- Checked first: owner-round "blank link names" did not reproduce (sweep of every screen: none; driver hides text). "Upstairs stays" in fresh setups' store picker = the built-in location list (data.js SITES), a multi-store direction question: added to IDEAS-TO-CHECK, not built.
- Proposal: "card reader stopped working" had four answers (Ring up/Ask, Skills, store-rule starter, know-how starter), and "Never type card numbers by hand" went against the owner's own rule (a card declined twice may be keyed in). One shared answer.
- Evidence: round 12 candidate list; Nielsen #4 consistency; PCI DSS (no card numbers on paper); restart-first is the standard reader troubleshooting step.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: one source, short on Ring up and full in Ask/Skills, owner's written rule still wins, step 4 names a manager if the owner doesn't answer.
- Built: shell.js SSApp.READER {short, full}; frontdesk Stuck?, ask.js, skills.js use it. Test reader18 (CI). sw v184. Also: damage-test accepts "Faire's window closed Dec 18" (date-bound check, same fix as PR 158).

## Dec 19 (Sat) app day, pass 1: round 13 + deposit carried to the special order
- Round 13: 5 new staff bots (zv82-86) + 1 owner (zv87). Grade D+ (staff 7.2, floor 7.0, 1 of 5 alone; owner 4.2). Summary /mnt/project-files/playtest-dec19-round13/SUMMARY.md.
- Proposal: a saved request's deposit and needed-by date were dropped on "Make it a special order" (zv87; confirmed in jot.js makeSpecial). Carry both; pickup shows them even before a price is set.
- Evidence: data loss caps the grade at D (GRADE.md); double charging erodes trust; Nielsen #1.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: also test price set later (collect price minus deposit) and deposit larger than price. Built.
- Built: jot.js makeSpecial carries paid + needBy; frontdesk due() "Price not set yet · they paid a $X deposit: take it off the price"; pickup line shows Needed by. Test depositcarry19 (CI). sw v185.
- "Sender name lost" (4 bots) = driver artifact (typed into the closed section's heading); noted in summary.

## Dec 19 (Sat) pass 2: Take a deposit steps
- Proposal: 2 of 5 round-13 staff bots (zv83, zv85) couldn't ring up a special-order deposit: the deposit box's link went to general Ring up steps and Ask gave cash-sale steps. Add "Take a deposit" steps using Shopify POS's own partial payment (Split payment, Mark as partially paid; at pickup Orders, Partially paid, Collect payment).
- Evidence: help.shopify.com "Multiple and partial payments"; checklist research (one documented path); Nielsen #10.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: drawer-balance line, one action per line with exact button names, "No Split payment button? tell the owner" fallback, re-test with slow readers. Built all; marked Starter steps for the owner to confirm.
- Built: frontdesk RING.deposit/depositPickup/depositSetup + "Take a deposit" section (#/ringup/deposit opens it); wantbook deposit boxes link there; ask.js deposit-ringing answer ahead of the general ring-up one. Test depositsteps19 (CI). sw v186.

## Dec 19 (Sat) pass 3: "Something else" says when there's no rule; package-not-ours starter
- Proposal: zv83 asked Something else about signing for an upstairs guest's package and got the Holds rule (a word match shown as the answer); zv86 got nothing for foreign coins. Lead with "No rule for exactly this yet. Until the owner answers, don't guess. If it can't wait, call or text the owner."; word matches only as "Maybe related (not an answer to this)". New starter 'notours' (a package that isn't for the store: don't sign unless the owner said staff may...), with search words and an Ask route.
- Evidence: Nielsen #5/#9; automation bias (Parasuraman & Manzey 2010); carrier practice (the signer takes responsibility).
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: only claim "on the owner's list" when saved (the existing "Written down for the owner" line follows the save), add an if-it-can't-wait step. Built.
- Built: away.js nomatch wording + maybe-related label, SYN notours; referee-data notours rule + situation; ask.js notours route (not triggered by an unexpected store delivery). Test nomatch19 (CI). sw v187.

## Dec 19 (Sat) pass 4: re-test round 14 + saved requests get staff actions
- Round 14 re-test (zv88-90, 3 new staff bots): the package starter worked (zv88); the gift-from-another-store refund worked (zv89). All 3 hit the same BLOCKER: a saved request on Customer pickup had no actions (no late deposit, no "it's here", no amount owed). Grade D+ (avg 6.9, floor 6.2, 0 of 3 alone).
- Proposal: each saved request on pickup says "Not ordered yet: the owner or a manager orders it", with "Add deposit" and "It's here: picked up" (asks the register price, then Collect price minus deposit, kept on screen); no-price deposit path in Take a deposit (a "Deposit:" custom sale, tax off; at pickup a discount for that amount).
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: store + show deposit and owed amount; Collect only after a price is typed; undo for both. Built.
- Built: frontdesk reqActions (+ undo toasts), pickup done card, no "Not found" under a hand-over; RING.deposit/depositPickup extra steps. Test reqact19 (CI). sw v188.
- Next: card + card split steps (zv90); scorecard "What-ifs not tried" after 5 of 5 (zv90, reproduce); "Starter answer" line wording for staff (zv88).

### Dec 19 (app day, fix 5): two cards on one sale
- Evidence: zv90 (round 14) could not split one sale across two friends' cards; Ring up a sale only had cash + card. Shopify POS help (Multiple and partial payments) covers card + card through Split payment.
- Proposal: a "Two cards" tab on Ring up a sale, with Ask and Need a decision? search pointing to it.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: second card is the exact rest shown; decline = retry or another way; explicit no-button fallback (two separate sales, say which); add "each pay half". Built.
- Built: RING.twocards + 4th tab (#/ringup/twocards opens it), Ask route before the cash+card one, payhint on Need a decision? search. Test twocards19 (CI). sw v189.
- Next: scorecard "What-ifs not tried" after 5 of 5 (zv90, reproduce); "Starter answer" line wording for staff (zv88).

### Dec 19 (app day, fix 6): practice score lost without Finish
- Evidence: zv90 (round 14) got 5 of 5 in What-ifs, but the week scorecard said "What-ifs not tried". Reproduced: the score was saved only on Finish.
- Proposal: save the room's score when the last answer is in; Finish still shows results.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES: count the try once; keep the best and say so; show "Score saved" at the last answer. Built.
- Built: runweek keep() called from the last reveal and from finish; "✓ Score saved to your week" chip; scorecard "What-ifs best N of 5". Test roomkeep19 (fails before the fix). sw v190.
- Next: "Starter answer" label wording for staff (zv88); $0 price scan starter; spill starter.

### Dec 19 (app day, fix 7): starter answers read as drafts; $0 price
- Evidence: zv88 "can't tell if this IS the store's rule or a draft", "Starter steps ... is owner talk"; zv82 read "Tag higher: charge the register price" on a $0.00 scan as giving it away; zv84 discounted a starter.
- Proposal + council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (say whose rule; no "may change"; $0 = ask owner or manager; same wording on deposit steps). Built.
- Built: SSApp.STARTER_SAY on Need a decision? starters and deposit steps; owner-only "confirm in Store rules"; pricetag starter $0 step (needs Christian's confirm, like all starters); "0.00", "no price" find it. Test starterwords19. sw v191.
- Next: spill starter (zv84: wet books / hot drink); "+ damaged" check-in confirmation (zv82); "I did this" self-ticks supervised tasks (zv82).

### Dec 19 (app day, fix 8): spill starter
- Evidence: zv84 cocoa spill matched only "A customer broke something" (pieces, dustpans), and its "Report damage" wasn't a link.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (slip first, kind without a script, leaks/electrical to the owner now, no unlinked Report damage). Built.
- Built: 'spill' starter (needs Christian's confirm) + situation ☕, search words, Ask route. Test spill19. sw v192.
- Next: new bot round zv91+ to re-test fixes 4-8; then "+ damaged" check-in confirmation (zv82), "I did this" self-ticks (zv82).

### Dec 19 (app day): round 15 re-test (zv91-94) + fix 9
- Round 15 (4 new staff bots: 67 low vision iPad, 19 ADHD iPhone SE, 41 Deaf ASL-first, 24 dyslexia Android): all fixes 4-8 worked (late deposit + hand-over, two cards, What-ifs saved without Finish, $0 answer, spill found). No blockers, no data loss. Avg 6.9, floor 6.4, 0 of 4 alone. Grade D+.
- Fix 9 (regression from fix 6, no council needed): "null" printed under each practice room's intro (zv91, zv92, zv94). The Score saved chip now sits in its own line; roomkeep19 checks all 3 rooms. sw v193.
- Top left: (1) "How we do it here"/Ask say "not written down" while a Need a decision? starter has the answer (zv91 dead end, zv93); (2) Ring up a sale buried under More on Home (zv92, zv94); (3) say-it-out-loud steps and a Day 5 pass rule a Deaf worker can't do (zv93); (4) Day 7 "what's left" is a wall of text (zv92, zv93, zv94); (5) Need a decision? search matches inside words ("pet" -> competitor) and results land below the fold.

### Dec 19 (app day, fix 10): ready answers where it said "not written down"
- Evidence: zv91 spill dead end ("How we do it here", Store rules, I need the owner all said not written down; the answer was tile 44 of 45); zv93 package; zv94 "pet" found "competitor".
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (also Store rules + I need the owner; Ask the owner stays first; big targets; re-run old searches). Built.
- Built: SSApp.findSituations (word starts, title + everyday words weighted) used by Need a decision? search; SSApp.readyAnswers on How we do it here (no hit) and I need the owner (as you type); Store rules empty state points to Need a decision?. Test readyans19. sw v194.
- Next: Ring up a sale on Home's main list (zv92, zv94); say/sign/write wording for Deaf staff (zv93); Day 7 "what's left" short list (zv92-94).

### Dec 19 (app day, fix 11): Ring up a sale on Home
- Evidence: zv92 (320px, ADHD) and zv94 (dyslexia) hunted for Ring up a sale under the closed "More" section.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (first or second; maybe drop a low-use tile; retest at 320px). Built second; kept Need a decision? (answer hub), so 9 tiles.
- Built: shell.js SIMPLE gets ringup second. Test ringtile19 (320px). sw v195.
- Next: say/sign/write wording for Deaf staff (zv93); Day 7 "what's left" short list (zv92-94).

### Dec 19 (app day, fix 12): say, sign or write
- Evidence: zv93 (Deaf, ASL first) could not pass Day 5 ("Said the day's numbers... Say it out loud"); Day 1 "Ask out loud"; cash steps spoken only.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (say who/how; screen the customer can see or paper; sweep all speech-only steps; re-test with a Deaf persona). Built; big-text "Show the customer" button went to the ideas list.
- Built: runweek day 1/5 wording, practice room order steps, counter-data cash lesson, till.js count-back. Test deafwords19 (+ runweek-test strings). sw v196.
- Next: Day 7 "what's left" short list + day names on "What you did alone" boxes (zv92-94).

### Dec 19 (app day, fix 13): week page opens with what's left
- Evidence: zv92, zv93, zv94 found "what's left" only at the bottom of a 5,400px page; the pass rule repeated 5 times; 5 unnamed "I did it alone" boxes.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (very top, jumpable heading, done state; rule once; day in accessible names). Built.
- Built: runweek leftCard (first card), daysCard rule once + ids, "I did Day N alone" + labels. Test weekleft19. sw v197.
- Next: bot round 16 (zv95+) re-testing fixes 9-13.

### Dec 19 (app day): round 16 (zv95-98) + fix 14
- Round 16 (16 first job 320px; 52 wheelchair, flat tablet; 35 Deaf lip-reader; 61 Spanish-first Android): fixes 9-13 worked (ready answer for spill/package, Ring up a sale tile, day list, two cards, late deposit). Avg 6.8, floor 6.2, 0 of 4 alone, 1 BLOCKER (Day 5 numbers, zv96 + zv97). Grade D+.
- Fix 14 (council r14 BACK WITH CHANGES): Day 5 numbers job opens Cash drawer (cash sales on count-out), last week optional via a manager, no-manager fallback. Staff seeing sales -> ideas list. sw v198.
- Left (ranked): What-ifs next question off-screen on small phones (zv92, zv95); cash steps + change helper still voice-only (zv97); pets/service-animal starter (zv94, zv96; ADA: service dogs allowed); Day 6 passed on week page vs "2 of 3" on First days (zv92, zv95); deposit box doesn't say to take it on the register (zv98); "Pass it on" shift note gives no confirmation (zv96); readyAnswers suggested wrong cards for "dog" (zv96: weak matches); Cash drawer doesn't show the allowed over/short (zv96); help bot "The The register" typo (zv97).

### Dec 19 (app day, fix 15): next What-if on top; cash say-or-show
- Evidence: zv92, zv95 (320px) saw the next What-if off-screen; zv97 (Deaf) cash steps and change helper voice-only.
- Council (one fresh Claude subagent; other AIs not reached): A BACK WITH CHANGES, B BACK. Built.
- Built: runweek next() scrolls the new question to the top and focuses it (aria-live card); RING.cash + change helper "say it or show". Test whatifscroll19. sw v199.
- Next: pets / service animal starter (zv94, zv96); Day 6 one source of truth (zv92, zv95); deposit box "take it on the register" line (zv98).

### Dec 19 (app day, fix 16): pets and service animals
- Evidence: zv94, zv96 asked "can I bring my dog in?"; nothing on Need a decision?; zv96 got unrelated suggestions (wrong change, checks) from I need the owner.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (decide first; step outside while you check; ESA not ADA). Built.
- Built: 'pets' starter (ADA 28 CFR 36.302(c) two questions; pet part is a starter for Christian), 🐕 situation, search words, Ask route; matcher ignores "customer/someone/asks/bring". Test pets19. sw v200.
- Next: Day 6 one source of truth (zv92, zv95); deposit box "take it on the register" line (zv98); shift note confirmation (zv96).

### Dec 19 (app day, fix 17): one done-state per day on both pages
- Evidence: zv92, zv95: week page "✓ Day 6" vs First days "2 of 3 done".
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES. Built: "Day check passed ✓ · Jobs: N of M" on First days; week page list + Daily checks show jobs left on passed days. weekleft19 extended. sw v201.
- Next: bot round 17 (zv99+) re-testing fixes 14-17.

### Dec 19 (app day): round 17 (zv99-102) + fix 18
- Round 17 (72 hearing aids, landscape tablet; 18 autistic literal, 320px; 28 tired nurse; 38 Ukrainian English learner): pets, two cards, day list worked. Avg 6.3, floor 5.6, 0 of 4 alone. Grade D. Worst: the ? help box sent "dog in a vest" to Dog Man books and "kid spilled soda" to the 18+ warning (zv99, zv101); answers one paragraph (zv99, zv102).
- Fix 18 (council r18 BACK WITH CHANGES): june.js answers from Need a decision? first (strong word-start matches, store rule else marked starter, steps one per line, "Open the full answer"); Need a decision? shows starter steps as a list (A.stepsEl). Test helpbox19. sw v202.
- Left (ranked): cash deposit makes the drawer count look over (zv101, data trust); "I did Day 5 alone" first try lost (zv99, nosave); "A customer wants…" box saves a question as a request (zv102); refund helper "Check" writes a real decision with no undo (zv100); Cash drawer shows no over/short limit (zv102, zv96); Day 5 has no "share" box (zv99, zv101); floating ? covers Next on 320px (zv100); Two cards says "first/second person" for one person with two cards (zv100).

### Dec 19 (app day, fix 19): limit button tells the owner, with undo
- Evidence: zv100 tapped "Check" to check an answer and wrote a permanent refund into the owner's log; zv93 confused "Check" with pay-by-check.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES. Built: "Check and tell the owner" + note line; Undo on the result and on What you decided today; entry kept as "taken back". Strong matches now need a title/everyday-word hit; the help box only answers "rule" situations (referee-test caught a tax-exempt card for an owner-away refund question). Test limitundo19. sw v203.
- "I did Day 5 alone" first-try loss (zv99): not reproduced (saves fine; boxes now day-named).

### Dec 19 (app day, fix 20): drawer limit shown; unrung cash
- Evidence: zv102, zv96 never saw the over/short limit the Day 1 rule points to; zv101's unrung $10 deposit made her count "over" and failed Day 1.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (limit on Cash drawer too; any unrung cash; count matches the register only). Built; kept the "don't add your own money" shortage step (see verdict-r20). Test drawlimit19. sw v204.
- Next: bot round 18 (zv103+) re-testing fixes 18-20.

### Dec 19 (app day, fix 21): help box says "not sure" on loose matches
- Evidence: round 18 (zv103-106, avg 6.8, floor 6.6, no blockers): zv104/zv106 got confident wrong ? answers on loose word matches; zv105 asked "what's left before I run the store alone?".
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; all built (generic words, score floor, no amounts in limit answers, fixed intents for "what's left" and "share today's numbers", "Not sure which one you mean" with closest links). Owner-away check moved first (referee-test). Test helpbox19 extended. sw v205.
- Next from round 18: What-ifs keep progress on reload (zv106); screen reader names on ? panel/search/drawer fields (zv103); "Something's broken" follow-up chips (zv104).

### Dec 19 (app day, fix 22): What-ifs keep progress after a reload
- Evidence: zv106 (round 18) pulled to refresh mid-room and was sent back to What-if 1 of 5 with the score lost.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built per person, 4-hour limit, version check, "Picked up where you left off · Start fresh" (see verdict-r22). Test whatifskeep19. sw v206.

### Dec 19 (app day, fix 23): screen reader names
- Evidence: zv103 (blind, VoiceOver, round 18): ? answers never read out, every "Go" link named "Go", search box with placeholder only, emoji read aloud before titles. WCAG 4.1.3, 2.4.4, 3.3.2, 1.1.1.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r23). Test srnames19. sw v207.

### Dec 19 (app day): bot round 19 (zv107-110)
- Personas: zv107 71, low vision + VoiceOver; zv108 19, ESL, 320px; zv109 45, ADHD, app-skeptic, laptop; zv110 24, deaf. Scores avg 6.3, floor 5.4 (zv109), grade D; 1 of 4 "yes, mostly" alone (zv110). No blockers.
- Top: over-limit "Send to the owner" vanished on redraw (zv108, zv110); help box wrong on a long card-reader sentence + "bathroom"/"what-ifs" not matched (zv109, zv107); Home quick box drops deposit/date (zv109); duplicate special order can't be removed (zv109); Practice room hub missing (zv107); Save note no confirmation (zv107); owner's cell number request has no answer (zv110); Two cards doesn't compute the half (zv108); Day 5 share has no numbers card (zv108).

### Dec 19 (app day, fix 24): over-limit result stays, with a send box
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES (see verdict-r24). Test overlimit19. Also fixed tests still looking for the search box's old aria-label (fix 23 gave it a visible label). sw v208.

### Dec 19 (app day, fix 25): help box understands long sentences and everyday words
- Evidence: zv109's mid-sale card-reader sentence got "Close the store"; zv107's "bathroom" and "What-ifs" got "not sure"/"don't know"; zv109: no warning about charging twice after a reader restart.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r25). Test helpwords19. sw v209.

### Dec 19 (app day, fix 26): Today box asks before dropping a deposit or date
- Evidence: zv109 typed a special order with "$10 deposit, needed in 2 weeks" in the Today box; it saved a plain note ("no deposit", no date) and he re-entered it, making a duplicate; a saved order's date came back after a reload.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r26). Test quickdeposit19. sw v210.

### Dec 19 (app day, fix 27): a request saved twice is flagged and can be removed
- Evidence: zv109 had two requests for one phone, each "$10.00 deposit taken", and no way to remove one.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r27). Test dupreq19. sw v211.

### Dec 19 (app day, fix 28): owner's cell number starter; numbers staff only
- Evidence: zv110 (deaf) could find nothing for a customer demanding the owner's cell; the number shows on staff screens with no warning.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r28). Starter awaits Christian's confirm. Help box: a how-to that points to a store rule is shown with the starter mark. Test ownerphone19. sw v212.
- CI catch (Dec 19): why-test and knowhow-test (feature checks) failed since fix 21: "should I grow or stay small" got the small-injury card; "where are the cleaning supplies" got the supplies limit instead of the store's own know-how. Fixed: more everyday words can't make a match sure (small, big, grow, stay...); with only everyday-word hits the handbook answers; the store's own know-how answers "where/how do I" questions first. sw v213.

### Dec 19 (app day): bot round 20 (zv111-114)
- Personas: zv111 62, no reading glasses, iPhone SE; zv112 17, autistic literal reader; zv113 38, ex-bank teller, keyboard only; zv114 29, hard of hearing + dyslexia, big text. Scores avg 6.6, floor 5.8 (zv111), grade D+; 1 of 4 alone (zv113). No blockers. Fixes 24-28 confirmed working (over-limit send + "asked the owner ✓", toilet/restroom, card reader sentence, duplicate remove, cell-number card, What-ifs resume).
- Top: phone box wiped + two Send/Undo (zv111, zv113); refund typed in Today box lost (zv111); change helper not found from ? (zv114); Day 5 share numbers has no place (zv113, also zv108); saved-request card cut off at 360px (zv112); What-if 5 names the wrong screen (zv112); week page wall of text (zv111, zv114); "Friday" = Christmas Day (zv111).

### Dec 19 (app day, fix 29): one send box that keeps the phone; refunds typed on Today go to the refund card
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r29). Tests overlimit19 + quickdeposit19 extended. sw v214.

### Dec 19 (app day, fix 30): the ? box works out change
- Evidence: zv114 asked "$50 cash for an $18.25 book" and got "not sure"; the helper is collapsed two screens down Ring up a sale.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r30). Test changeask19. sw v215.

### Dec 19 (app day, fix 31): count-out passes on today's numbers
- Evidence: zv113, zv108, zv105: Day 5 "share today's numbers" had nowhere to go; they wrote notes by hand and ticked the job themselves.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r31). Test sharenums19. sw v216.

### Dec 19 (app day): bot round 21 (zv115-118)
- Personas: zv115 55, shaky hands; zv116 21, Hmong-English, budget Android; zv117 67, retired nurse, 200% magnifier tablet; zv118 26, gamer who pokes edges. Scores avg 7.1, floor 6.6 (best floor so far), grade D+; 1 of 4 "mostly yes" alone (zv116). Fixes 29-31 confirmed (refund box offer, change answer, pass on numbers, duplicate remove, What-ifs resume).
- Top: count-out typed numbers blanked once (zv115; not reproduced: a redraw and a sync copy keep them, only a changed session id would wipe); cash quiz wipes answers (zv117); "More room" page drops deposit/date (zv116); "do we have Return of the King" in ? box -> refunds, "25% off" in Today box saved as a note, Ask page customer script for a staff question (zv118); fainting answer has no owner button (zv117); I need the owner suggestions push Send down (zv115).

### Dec 19 (app day, fix 32): cash quiz keeps answers and marks what to look at again
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r32). Tip now says nine cards, six questions. Test cashquiz19. sw v217.
- CI catch (Dec 19): deafwords19 still looked for "say it, sign it, or write it" in Day 5's job; it now checks the written pass-on (fix 31). All round 17-19 tests re-run locally: green.

### Dec 19 (app day, fix 33): the asking boxes agree
- Evidence: zv116 typed "paid $10 deposit, needed by Friday" on the More room page: saved as a plain note, deposit and date lost; zv118 "25% off" in the Today box saved as a request; "do we have Return of the King" in the ? box got refunds.
- Built: one shared parser (deposit, "in N days/weeks", "by <weekday>", name) for both boxes, prefilled on the order form; More room asks the same deposit/date question; Today box offers the discount card; ? box answers "do we have / in stock" with Title search, the shelf and "A book we don't have" (refunds one tap away). Dates use the local day.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r33). Test asksame19. sw v218.

### Dec 19 (app day): bot round 22 (zv119-122)
- Personas: zv119 63, retired farmer, first smartphone, large text; zv120 30, bilingual, keyboard only (wrist brace), laptop; zv121 18, anxious, cracked-screen Android; zv122 47, ex-office manager, iPad, wants less hand-holding. Scores avg 6.4, floor 5.6 (zv120), grade D; 0 of 4 "yes" alone (zv122 yes on the work, no on paper).
- Top: holds saved as special orders with the price as deposit (zv120); Day 5 "Store policies" = "course not found" (zv120); keyboard focus lost after buttons (zv120); no way to see our own stock count, "Title search" shows vendors only (zv119); cash training locks the count-out at closing (zv122); ? box missed "internet down, can I take cards" (zv122); change helper ignores a $100 bill and the drawer (zv119); I need the owner suggestions move Send (zv121, again); asking for the owner counted against new staff (zv121); "I know my way" still shows lesson cards (zv122).

### Dec 19 (app day, fix 34): holds are holds
- Built: "Hold something we have" on Customer wants, "A hold?" question in the Today box and More room with a Hold until date and deposit to check, saved as Hold · on our shelf (amber once it ran out), never an order; deposit = amount next to the word; "Dec 28", "12/28", "next Thursday", "until payday", 7-digit phones read; Store policies not written yet -> read Store rules + "I read the store rules" (stand-in pass, cleared when the owner writes the course).
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r34). Test holdsave22. sw v219.

### Dec 19 (app day, fix 35): "Do we have it?"
- Evidence: zv119 gave up on "do you have Lonesome Dove?" (dead end): Ask and the ? box pointed to Title search, which shows vendor lists, not our count; Inventory is lead and up.
- Built: read-only "Do we have it?" box on Customer wants (title, author or ISBN, scanner) with count, section, retail price from the stock list and "not a live count: check the shelf"; ? box answers from the same list; Title search's empty result links to it.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r35). Test havestock22. sw v220.

### Dec 19 (app day, fix 36): keyboard focus stays put
- Evidence: zv120 (keyboard only) lost focus to the page top after "Helped a customer" and other buttons (~13 Tabs back each time); Escape didn't close the Menu.
- Built: the shared redraw puts focus back on the same control (stable key, then words without counts, then position, then the heading), without scrolling; text boxes untouched; Escape closes the Menu and returns focus to it.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r36). Test kbfocus22. sw v221.

### Dec 19 (app day): bot round 23 (zv123-126)
- Personas: zv123 41, Ukrainian-English careful reader, iPhone; zv124 55, low vision, keyboard + 200% zoom, laptop; zv125 19, ADHD fast tapper, low-battery Android; zv126 70, retired-teacher volunteer, iPad, money-worried. Scores avg 6.0, floor 5.4 (zv123), grade D; 0 of 4 alone.
- Top: "Do we have it?" BLOCKER on a real store (stock list empty, no register steps) (zv123, zv126); hold/deposit saved with no name or phone, can't be found or fixed, re-entry doubles the deposit (zv123, zv125); count-out result off screen after Finish (zv124); I need the owner suggestions shift the page and a typed message was lost (zv126, again); no record of past drawer counts for staff (zv126); refund card records before questions are answered (zv125); "special order" alone triggers the deposit/date question (zv125); Take an order ticks without an order (zv123); ? box misses "where is the special order I saved", "saved requests" (zv125); research walls under lessons and the Cash drawer ? (zv123, zv126).

### Dec 19 (app day, fix 37): "Do we have it?" reads Shopify's stock
- Built: on a signed-in device the box and the ? box read Shopify's own stock table (title words or ISBN; title, type, price, available; "as of" time, warning past 6 hours), then the app's stock list; with neither, a plain "this device can't see the stock count yet" and 3 register steps.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r37). Test havelive23. sw v222.

### Dec 19 (app day, fix 38): money and holds always have someone to give them back to
- Built: a deposit or hold can't be saved without a name and a phone/email (loose check; "They won't give a phone: save with the name"); the hold question has Name/Phone; same title + deposit within an hour warns with "Save anyway"; old ones without a name show on Customer pickup with "Add name and phone" and are counted on the owner's sort list; the order form's "Deposit taken" starts empty; the hold message says to ring the deposit.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r38). Test depositname23. sw v223.

### Dec 19 (app day, fix 39): the count-out result is where you are
- Built: after Finish my drawer the result card gets scrolled to and focused once; the next count-in waits folded for 30 minutes; a wrong-change claim written this shift is set beside the over/short result (matches: set it aside and tell the owner; doesn't match or short: don't pay yet, tell the owner).
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r39). Test tillresult23. sw v224.

### Dec 19 (app day, fix 40): "I need the owner" never loses your words
- Evidence: 3 rounds running (zv115, zv121, zv126): suggestions pushed Send down, a passing word ("charge", "kid") brought a wrong answer, a tap left the page and the message was lost.
- Built: suggestions under the Send button, after a pause, real topic words only (favor and lost-child answers need their own words), open in place; the message and "Needed today" kept per person for 8 hours with "Your unsent message is back · Clear it"; cleared once sent.
- Council (one fresh Claude subagent; other AIs not reached): BACK WITH CHANGES; built (see verdict-r40). Test needowner23. sw v225.

## Dec 19: round 24 re-test + fix 41
- Round 24 (zv127-130, re-test of fixes 33-40): D+ avg 6.8, floor 6.2 (zv127 6.4, zv128 7.8, zv129 6.2, zv130 6.8). Top: "Do we have it?" said "Not in our stock list" for everything when the Shopify table was empty (zv130); no stock check from Home (zv127); an unfinished order with a deposit was lost on Home (zv129); deposit shorthand "$15 dep pd" not read.
- Fix 41 (council r41, backed with changes): "Do we have it?" checks that Shopify has products before trusting a "none found" (empty = "This device can't see the stock count yet" + register steps; re-checked after 5 minutes); a "no" on a Shopify list older than 6 hours says it may be out of date; "🔎 Do we have it?" link in the Today box; counter tips say "Do we have it?" instead of "Title search"; Saved requests header names holds. Test havelive23 (sw v226).
- Fix 42 (council r42, backed with changes): counter shorthand "$15 dep pd", "dep $20", "pd 10" read as a deposit and leave the title ("Depot" left alone); the deposit typed on "A book we don't have" is kept on the device as it is typed; an unfinished order shows on Today ("Unfinished order … $15.00 deposit taken · Finish it ›", amber with money) until saved; a name after a comma before the phone is read as the name, never title words like "Part One". Test shorthand24 (sw v227).

## Dec 19: round 25 + fix 43
- Round 25 (zv131-134, re-test of fixes 40-42): D+ avg 6.7, floor 5.6 (zv131 6.6, zv132 7.4, zv133 7.2, zv134 5.6). Fixes 41-42 confirmed (unfinished order on Today, shorthand deposit, owner draft kept). Top: count-out cash-sales number written over by the late register figure (zv134, data trust); "Take an order" ticks without a saved order (zv133); can't count out with no drawer counted in, and cash training locks the drawer at closing (zv132); saved items show in two lists (zv131); hold dates in shorthand ("til fri") not read and the hold rule shows after saving; owner-needed count still discourages asking (zv133); pickup has no way to find a past deposit (zv134; week seed has no special orders).
- Fix 43 (council r43, backed with changes): the register's late answer never writes into a cash-sales or refunds box someone typed in; the register figure shows beside it ("You typed $86.50; the register (Shopify POS) says $0.00", announced); the boxes read "$86.50" and "1,086.50", and an unreadable amount stops Finish with a plain message. Test tilltyped25 (sw v228).
- Fix 44 (council r44, backed with changes): Day 4 "Take an order for a customer" ticks only once this person saved a customer order (order form, or the Today box with a date or deposit); opening the screen, someone else's order or a plain note don't count; wording "This ticks when you save the order." Next: other visit-only jobs ("Open Need a decision?"). Test wantdone25 (sw v229).
- Fix 45 (council r45, backed with changes): closing with no drawer counted in, or before cash training, has one honest way through. Untrained: folded "Closing up right now…" steps (don't guess, only you and the owner touch it, numbers on paper and typed to the owner, lock away) plus the short wrong-change answer on the lock screen. Trained with no drawer open: "Closing, and nobody counted the drawer in today?" (count in the float, tick "closing count", count out at once; the shift is marked). "Sent" now says the answer shows under My questions. Test closeup25 (sw v230).
- Fix 46 (council r46, backed with changes): shorthand dates read ("til fri", "thru sat", "tmrw"; day names only after until/by/next/on, so "Friday Night Lights" stays a title); hold words leave a hold's title only as a command at the start or end ("The Hold Steady" stays); the hold card's note updates live and warns past the store's hold limit before saving, with "Use the 3-day limit"; the jot page names saved orders and holds once with a link to Saved requests and lists only notes to sort. Test holdfri25 (sw v231).
- CI fix (sw v232): after fix 40's NEED map, a search for just "charge" no longer found the phone-charging answer (starters11). "charge" alone or "charge my phone" counts again; "I did not charge them" still doesn't.

## Dec 19: round 26 + fix 47
- Round 26 (zv135-138, re-test of fixes 43-46; the machine restarted mid-run, bots restarted their drivers, zv138 partial): D avg 6.5, floor 6.0 (zv135 6.0, zv136 7.0, zv137 6.2, zv138 6.6 partial). Confirmed: closing count path and marking, hold "next Tuesday", typed count kept. Top: closing count prefills sales since count-in, not the whole day, and no envelope line (zv135); paper route can't tick the closing checklist (zv135); count-out takes three Finish taps and calls a within-limit result a problem (zv136); "null" on the hold card and messy hold titles (zv135, regression from fix 46); search "bag/keep/counter" missed the behind-the-counter card (zv137); make-it-right limit has no number (zv138, open since round 23); title not carried from "Do we have it?" to the order form (zv136, zv138); deposit/phone not shown on "Waiting for an OK" line (zv137).
- Fix 47 (council r47, backed with changes): no stray "null" on the hold card; "Hold The …" and a leftover "until" leave a hold's title ("Hold Me Closer" stays); "Paid nothing yet" and double dots leave titles; "bag", "keep", "counter" find the behind-the-counter card again, "keep the change" and "counter-offer" don't. Tests holdfri25 + starters11 (sw v233).
- Fix 48 (council r48, backed with changes): closing paths finished. Paper route: "Take the cash training now" link and "I did the paper count and told the owner" (ticks the closing step, records the claim); the owner sees "Paper counts to check (N)" with "Counted it ✓". A closing count asks the register from midnight, or from the last shift counted out today, and says "today". Test closeup25 (sw v234).
- Fix 49 (council r49, backed with changes): the wrong-change answer and the cash drawer's lock screen show the make-it-right limit in dollars (marked as the app's starting amount until the owner sets one; no amount: don't pay, tell the owner); count-out: the register-mismatch warning also says the over/short so the next tap finishes, no "count again" when a note is written and it's within the limit, and a within-limit result says "· within the store's $5.00 limit ✓" with the note shown. Test calmcount26 (sw v235).
- Fix 50 (council r50, backed with changes): "Do we have it?" not-found link reads "A book we don't have: order it" and opens the order form with the title typed; the order form's save message repeats name, phone and deposit; each Waiting for an OK line shows "Phone: …" and "Deposit: … taken / none". Test titlecarry26 (sw v236).

## Dec 19: round 27 + fix 51
- Round 27 (zv139-142, re-test of fixes 47-50): D+ avg 7.2, floor 6.8 (zv139 7.4, zv140 6.8, zv141 6.8, zv142 7.6); 0 of 4 alone, no blockers. Confirmed: within-limit count-out one tap with the envelope line, closing count marked, hold shorthand and dates, title carried, owner draft kept, refund with owner away. Top: book title filled as the customer's name from "X special order $15 dep pd" (zv141, data trust); false "you typed a deposit or date" note on the order form (zv139, zv142); cash taken after count-out has no instructions (zv139); closing while clocked out (zv141); buttons moving under the finger on I need the owner and no undo for a misfiled Today entry (zv140); "Do we have it?" still can't see stock and says "Shopify" (zv142).
- Fix 51 (council r51, backed with changes): a name guessed from "X special order" that would leave no title is the title (the name stays blank and the box says "Name needed: a deposit was taken"); the order form's "mentions a deposit or a date" note shows only when one really came over. Test titlecarry26 (sw v237).
- Fix 52 (council r52, backed with changes): once today's drawer is counted out, deposit messages (hold card before saving, order form deposit box, hold saved message) say to ring it on the register but put the cash in a named envelope beside the deposit envelope, and the hold is marked for the owner ("cash in an envelope: taken after count-out"); ticking a checklist step while clocked out asks once a day "You are clocked out… [Clock in now]". Test aftercount27 (sw v238).
- Fix 53 (council r53, backed with changes): "Do we have it?" says "the register" instead of "Shopify" in staff text ("The app can't see how many we have yet (the owner can turn that on). Check on the register instead:"); Need a decision? search finds coat/jacket/umbrella/stroller/purse and plurals of 4-letter words. Tests havelive23 + starters11 (sw v239).
- Fix 54 (council r54, backed with changes): every save from the Today box shows Undo for 20 seconds ("Taken back: nothing was saved."); the More room page lists "Saved by you today" with Remove (and "Put it back") until someone picks the entry up. Test jotundo27 (sw v240).

## Dec 19: round 28 + fix 55
- Round 28 (zv143-146, re-test of fixes 51-54): D+ avg 6.7, floor 6.4 (zv143 7.0, zv144 6.4, zv145 6.8, zv146 6.6); 0 of 4 alone, no blockers. Confirmed: clocked-out ask on a checklist tick, Undo and "Saved by you today", deposit with no phone, name/phone/date read from the Today box, owner draft kept. Top: a question typed in Need a decision? > Something else was gone after helping a customer, and "Clear it" moved the "Needed today" tick so a click wiped the I need the owner draft (zv144; buttons moving is the third round); "Written ✓" didn't say the owner sees it, so notes were sent twice (zv143, zv145); the Hold pop-up closes when scrolled with a large font, so Save seems to do nothing (zv145); no edit for a saved request; "Started earlier? Tell the owner" has no button (zv143); shared iPad never asks who is working (zv146, test login).
- Fix 55 (council r55, backed with changes): Something else and every Save-note box keep what was typed, per signed-in person and the same day only, until asked or saved ("Your unsent words are back."); on I need the owner the "message is back · Clear it" line sits under Send so nothing above Send moves, and Clear it has a 20-second "Put it back"; Save note says "Written down. The owner sees it on their list." with "Need an answer? Ask the owner ›" that carries the words over. Not done from the verdict: a two-step clear (the undo covers it) and wiping drafts at sign-out (drafts are per person and end with the day). Test drafts28 (sw v241).
- Fix 56 (council r56, backed with changes): the "A hold?" box and the "Looks like a deposit or a date" boxes (Today and the hold page) are marked keep-open: a background sync waits while one is open, and any redraw of the same screen opens it again with the name, phone, date and deposit typed in it kept (zv145 saw it close while scrolling with a large font, so Save seemed to do nothing); with a deposit typed, the limit note reads "Past the store's 3-day hold limit, with a deposit: OK." Not done: an audit of every other hidden box (next pass). Test holdopen28 (sw v242).
- Fix 57 (council r57, backed with changes): after "Clock in now", the message offers "Tell the owner my real start time" for a minute, and I need the owner always has "Forgot to clock in? Ask the owner to fix my start time"; both write "TIME FIX: I forgot to clock in on <date>. I started at __ (the app clocked me in at <time>). Please fix my start time.", show a large time picker, and won't send while the time is blank. Staff still can't edit punches; the owner fixes them. Test aftercount27 (sw v243).

## Dec 19: round 29 + fix 58
- Round 29 (zv147-150, re-test of fixes 55-57): D avg 6.3, floor 5.6 (zv147 6.6, zv148 5.6, zv149 6.8, zv150 6.2); 0 of 4 alone, no blockers. Confirmed: Something else draft survives an interruption, Clear it + Put it back, owner draft back after Home, time-fix message with picker, hold read from one sentence and found on a new device. Top: hold title cut to "The Hobb" (zv147, data trust); "null" on Something else and How we do it here > Ask (zv147, zv148); no Edit on a saved hold or request (zv147, zv150, zv145 last round); the clock card and its toast have no "forgot to clock in" link, and hours don't show the waiting fix (zv148); "Put it back" gone after 30 seconds (zv149); a hold ticks "Take an order" (zv147, zv150); wrong canned answer (refunds) on a Something else question about buying used comics (zv147); deposit has no who/when/cash-or-card (zv150); "Saved by you today (2)" vs "1 saved" (zv150).
- Fix 58 (council r58, backed with changes): the date-reading pattern removes "it" only as a whole word, so "Hold The Hobbit until next Friday" keeps "The Hobbit" (also Rabbit Hole, The Habit). "null" on screen: the two call sites fixed, and 42 other places that passed "cond ? x : null" straight to append/replaceChildren/before/after now pass an empty string; a test scans all app code so it can't come back. (A global patch of append was tried and dropped on the council's advice.) Test null29 (sw v244).
- Fix 59 (council r59, backed with changes): every saved hold or request on Customer pickup has "Fix name, phone or title" (title, name, phone, hold-until in place). The deposit stays on its own button and is named on the form; with a deposit the name can't be emptied; a phone under 7 digits is caught. Each fix is kept on the entry (who, when, old values of only what changed); the card says "Fixed, last by X at time (was: …)" with "Put that back" at any time, and the 20-second Undo puts back only what that edit changed. Not done: a confirm step and a two-editor version check. Test reqedit29 (sw v245).
- Fix 60 (council r60, backed with changes): the clock card has "Forgot to clock in, or clocked in late? Ask the owner to fix my time" (the TIME FIX message with the time picker); while one waits the card says "Waiting for the owner · Time fix sent: … Your hours here stay as they are until the owner fixes the time." and hides the link (no duplicate), and once answered it says so with a link to the answer. TIME FIX messages are logged on their own scorecard line ("1 time fix sent (not counted)"), not as needing the owner. Holds and removed entries no longer tick "Take an order for a customer". Tests clockfix29 + wantdone25 (sw v246).

## Dec 19: round 30 + fix 61
- Round 30 (zv151-154, re-test of fixes 58-60): D+ avg 7.0, floor 6.6 (zv151 6.8, zv152 7.2, zv153 7.2, zv154 6.6); 1 of 4 could run the store alone (zv153), the first this week; no blockers. Confirmed: hold edit in place with old values, time-fix from the clock card and the clocked-out ask, waiting fix shown, scorecard "time fix sent (not counted)", drafts kept. Top: confident wrong answer from one word ("flyers by the register" -> register steps, zv154; manga/comics, zv151, zv147 last round); hold title keeps the parsed name and phone, and "call" stays in a title (zv151, zv153); a wrong-length phone files the request as an unsorted note (zv153); "Shared tablet? Turn on PINs" has no off switch and removes Clock out (zv154); pay page shows $0 with the waiting time fix hidden, and manager tips on it (zv152); the I need the owner box stops at 120 characters? (zv153, to check); old Undo messages follow to other pages (zv153).
- Fix 61 (council r61, backed with changes): a permission or policy-shaped question ("can/may/is it ok … leave/post/bring/eat/film/park…", "do we buy/trade/carry…", "are customers allowed to…", "what's our policy on…") is never answered from the how-to list. The ? box says "Nothing is written about this yet, so don't guess. It's on the owner's list now. If a customer is waiting, say: …" with I need the owner and "Maybe related (not an answer): …"; Something else says "No rule for exactly this yet. It's written down for the owner…" first. Payment and how-to questions answer as before (tested). Not done: a two-content-word minimum for every how-to match (next if over-matching shows up again). Test askmaybe30 (sw v247).
- Fix 62 (council r62, backed with changes): the Today box and order reader drop the word right before the phone ("call", "phone:", "text") with the number, and only that one ("The Last Phone Call" stays); read a labelled name ("Name Sarah Lin"), "Mr. Chen wants…", "Raj Patel holds…" and "… for Mrs Abbott" ("Mrs Dalloway" as a title stays). A phone with the wrong number of digits is still read as the phone and saves as typed (no extra step at the counter), marked "Check this number" on Customer pickup, with a 20-second "Fix it" that opens that customer; fixing the phone clears the mark. Test titleclean30 (sw v248).
- CI fix (sw v249): fix 61 turned "can a customer bring their dog in" into a "maybe" (pets19 failed on a711adc). A store-rule answer (pets, filming, holds, donations…) is the answer to a policy question, so only plain how-tos become "maybe related". askmaybe30 now checks pets and filming too.
- Fix 63 (council r63, backed with changes): "Shared tablet? Turn on PINs" now has a 60-second Undo and says the off switch needs no PIN; Sign-in safety shows "This device asks for a PIN" with "This is my own phone: stop asking for a PIN" first on the page whenever the device is marked shared (signed in or not; store mode keeps its own way out). The hours and pay card shows a waiting time fix ("1 time fix waiting · … These hours change once the owner fixes it."), marks the hours "(so far, not final: a time fix is waiting)", and lists today's punches. The schedule tip reads "Your shifts and hours. Managers and the owner tap a day to change who works." Test sharedpay30 (sw v250).

## Dec 19: round 31 + fixes 64-65
- Round 31 (zv155-158, re-test of fixes 61-63): D+ avg 6.55, floor 6.0 (zv155 6.0, zv156 6.8, zv157 6.4, zv158 7.0); 0 of 4 alone, no blockers. Top items: an 11-digit phone was cut to 10 digits with the extra digit left in the title; after asking the owner the box kept the words beside "unsent words are back" and a redraw wiped the answer; a stray "null" on a ready answer.
- Fix 64 (council r64, backed with changes): a phone is never cut (no digit may follow the match); "+1" and "1-" in front are read whole; "ext 12" stays with the number and isn't counted; "Mrs Vang 715-…" reads the name; the fix form marks a wrong digit count "Check this number" too.
- Fix 65 (council r64, backed with changes): Something else clears the box after Ask and opens with "✓ Sent to the owner's list"; the answer stays on screen through redraws until a new question or "Done with this" (same day); "Customer waiting? Send it now as needed today" works once and then says when it was sent; the list reads "Asked the owner" under "What you asked or decided today"; no "null" from the ready-answer line.
- Fix 66 (council r66, backed with a tweak): the 7-day scorecard row is "Questions you asked" with "(asking on days 1 to 5 is how you learn)", and the footer says questions never lower the grade on days 1 to 5; turning on PINs for a shared tablet says it also signs out after 12 hours without use; the Sign-in safety off switch redraws the page so the Stay signed in card agrees at once; both off switches say "phone or computer".

## Dec 19: round 32 + fixes 67-68
- Round 32 (zv159-162, re-test of fixes 64-66): D+ avg 7.2 (up from 6.6), floor 6.0 (zv159 7.6, zv160 7.2, zv161 7.8, zv162 6.0); 1 of 4 could run the store alone (zv160). Confirmed: extension kept with the phone, asked question survives an interruption, time fix fills the message, scorecard no longer scolds. Dead end: selling a gift card (zv162). Open: "needed today" only after Ask (zv161), "pay half" matched the two-cards how-to, cash training locks the first closing count, PIN pad has no "No PIN yet?" line and anyone can turn PINs off, "stop asking for a PIN" wording on a store laptop, long text at money moments, three progress pages.
- Fix 67 (council r67, backed with changes): Ring up a sale has "🎫 Sell a gift card" starter steps (Add gift card button first; else a Custom sale named Gift card, Charge taxes off, a store card with amount/date/initials, the owner's gift card list or tell the owner). Ask, the Need a decision? search and the customer-wants box ("A gift card? Sell a gift card / Check or use one / No, save it as a note") point there.
- Fix 68 (council r67): "Hold Fourth Wing for Mr Lee 715-…" leaves "for" out of the title; the scorecard counts only judgment calls on days 6 and 7 and marks money or safety questions "always right to ask, not counted".
- Fix 69 (council r69, backed with changes): the PIN pad says "Ask the owner or a manager to set one for you now"; Ask sends "what is my PIN" to Clock in or out (it found Pinterest pins); turning a shared tablet's PINs off ("Stop asking for a PIN on this device", on Sign-in safety and under the PIN pad, which now says "PINs are on for this device") takes a manager's or the owner's PIN every time, and a wrong or staff PIN leaves "Please turn off PINs…" ready on I need the owner. The 60-second Undo right after turning PINs on stays.

## Dec 19: round 33 + fixes 70-71
- Round 33 (zv163-166, re-test of fixes 67-69): D+ avg 7.1, floor 5.6 (zv163 7.8, zv164 5.6, zv165 7.6, zv166 7.4); 0 of 4 alone; one blocker: no PIN on a shared tablet meant no way to clock out (zv164). Confirmed: gift card steps found from the Today box, manager PIN needed to turn PINs off, scorecard answers the money-question worry. Open: two Undo messages for one save (zv163), "return online" search misses the website-return card, a "log a gift card sale" spot, staff answering customer emails (owner setting), "pay part now, rest later" card, thief tip after an honest short drawer, "Your next 3 things" on Your first days.
- Fix 70 (council r70, backed with changes): under the PIN pad, "Done for today and no PIN? Send my stop time to the owner" opens I need the owner with a TIME FIX stop-time message (time picked, Send blocked until it is, "Sent. The owner fixes your time"); every Undo message closes when the page changes (after its first 1.5 s), and the PIN-on Undo is 15 seconds instead of 60.
- Fix 71 (council r71, backed with a change): the refund answer names the limit ("Store credit if it's $25.00 or less."), with "Over $25.00? Don't give it yet" and "Type the amount now ›" that jumps to the amount box.
- Fix 72 (council r72, backed with a change): saving through "No, save it as a note" showed two Saved messages with two Undos (one stayed "Saved" after the other was undone). add() now takes the caller's own words so one save says one thing, with a per-item backstop; the message says "remove it later under Saved by you today (Customer wants… page)" instead of "the More room page"; a hold says "Find it on the shelf first."

## Dec 19: round 34 + fix 73
- Round 34 (zv167-170, re-test of fixes 70-72): D+ avg 6.7, floor 6.0 (zv167 6.0, zv168 6.8, zv169 7.2, zv170 6.8); 0 of 4 alone, no blockers. Confirmed: no stale messages between pages, refund limit named, holds parsed from one sentence. Open: who is working on a shared device signed in as someone else (zv167), "owner away" mode handing decisions to the manager (zv170), a place to log a gift card sale (three bots), Return/refund button on Ring up a sale and Home, one "what's left" page, Menu lists no jobs. Not reproduced: a fast Save that saved nothing (zv168), a customer phone missing on an over-limit refund (zv170).
- Fix 73 (council r73, backed with changes): the same refund or discount amount (same answer path) on the same card within 5 minutes isn't recorded twice, with "Record it again" for a real second one, and the button rests 1.5 s after recording; messages stack in one column above the bottom bar (past two, the oldest plain one closes; an Undo is never closed to make room); save messages are shorter ("Wrong? Undo, or later: Saved by you today.").
- Fix 74 (council r74): Ring up a sale has one compact row under its title: "↩️ Return or refund" (opens the refund card), "🎫 Sell a gift card" and "💰 Take a deposit" (open their steps), so returns and gift cards aren't 2,000+ px down or behind "Stuck?".

## Dec 19: round 35 + fix 75
- Round 35 (zv171-174, re-test of fixes 73-74): D+ avg 6.8, floor 6.4 (zv171 6.4, zv172 7.0, zv173 6.8, zv174 6.8), the best floor this week; 0 of 4 alone, no blockers. Confirmed: "Record it again" for two same-price refunds, gift card shortcut at the top of Ring up a sale. Open: a "Back to the sale" button after a return, warnings that close before a slow reader finishes (hold limit), refund answer shows lines that don't fit the answers, per-customer refund total, gift card sale log, one "what's left" page, next step after a time fix ("Still working? Clock in now").
- Fix 75 (council r75, backed with changes): after Enter saves a request, the cursor goes back into the new box (reproduced: the redraw dropped the cursor and the next request typed went nowhere, 1 of 3 saved); the week scorecard counts an over/short drawer with a real written reason (15+ characters, up to 4x the limit) as done, shown apart ("· 1 off but explained honestly"); Undo on messages is white and bold.
- Fix 76 (council r76, backed with a change): sending a start-time fix while clocked out says "Sent. Still working? Clock in now: the owner moves your start back to the time you picked." with a "Clock in now" button (60 s, opens the Clock screen); the refund card reached from Ring up a sale has "← Back to the sale" for the rest of the session.

## Dec 19: round 36 + fix 77
- Round 36 (zv175-178, re-test of fixes 75-76): D+ avg 6.9, floor 6.4 (zv175 6.8, zv176 6.4, zv177 7.4, zv178 7.0); 0 of 4 alone, no blockers. Confirmed: fast Today-box saves all land, the honest-note drawer rule, Return/Gift card/Deposit links on Ring up a sale. Found: "Clock in now" only opened the clock (zv175); the same $20 refund saved twice after a reload (zv178); late cash sale after count-out has no home (zv176); gift card log wanted (waits on the owner's gift card pick); long pages on small phones.
- Fix 77 (council r77, backed with changes): "Clock in now" in the time-fix message clocks in for real on the person's own phone, opens the clock and says "Clocked in at …"; if it can't, it says "You are NOT clocked in yet". The duplicate guard reads the saved decision list (survives a reload): same situation, person and amount, same note (or the same answer when there's no note), within 10 minutes. "Record it again" is marked on the owner's list. The card's Undo names the entry ("Undo this $20.00 (9:41 AM)"). Tests: clockfix29, refundlim33.

## Dec 19: round 37 + fix 78
- Round 37 (zv179-182, re-test of fix 77): D+ avg 7.1, floor 6.2 (zv179 7.6, zv180 7.2, zv181 7.4, zv182 6.2); 0 of 4 alone; one goal given up (zv182: a cash sale after the drawer was counted out). Confirmed: "Clock in now" clocks in (zv179), the duplicate refund is caught after a reload (zv180). Found: no home for a late cash sale (3rd bot); "you are clocked out, not paid" nag right after clocking out; half-typed drawer counts lost on reload; owner's answers don't show on Home; "Saved by you today" hard to find; gift card log (waits on the owner's pick).
- Fix 78 (council r78, backed with changes): after count-out, Cash drawer has "Sold something for cash after counting out?" (amount required, optional note): ring it on the register, cash in its own envelope next to the deposit envelope. It is saved on that night's count, shown under the result, in the owner's drawer history, and the next count-in explains the extra. Ring up a sale and the Need a decision? money topic show the same steps with a link while the drawer is counted out. Ticking a step within an hour of clocking out now says "You clocked out at 5:32 PM. That's fine: closing steps still save, and nothing is running." with "Still working? Clock in" as the second choice. Test: latesale37.

## Dec 19: round 38 + fix 79
- Round 38 (zv183-186, re-test of fix 78): D+ avg 7.25, floor 7.0 (zv183 7.8, zv184 7.0, zv185 7.0, zv186 7.2), the best floor so far; 0 of 4 alone, no blockers. Confirmed: the late-sale box fits (zv183, zv186), the next count-in knew about it, the calm note after clocking out, the duplicate refund guard after a reload (zv184). Found: half-typed count-in lost on reload (2nd round); count-in off by exactly the late sale only said "count again"; late-sale steps assumed a deposit envelope and didn't say where change comes from; its note not shown; "Saved by you today" hard to find (3rd round); owner answers not on Home; refund steps below a "full refund" answer still talk store credit; gift card / store credit log (waits on the owner's pick).
- Fix 79 (council r79, backed with changes): the count-in keeps a draft through a reload, like the count-out ("Picked up where you left off"), cleared when the drawer starts. Off by exactly last night's late sale: "That's last night's $14.00 late cash sale. Take $14.00 out, put it in its envelope for the owner, then count $150.00."; keeping it is allowed with a plain note, no manager warning. Late-sale steps are three numbered lines (change from the drawer, take the sale amount back out, own envelope with the deposit envelope only when there was a deposit). The typed note shows beside the amount and in the drawer history. Test: drawerdraft38.
- Fix 80 (council r80, backed with changes): "Saved by you today" is one tap away. The save message links to it beside Undo; the Home box always shows "📝 Saved by you today (N)" (also at 0, so people learn where saves go; not on a shared kiosk); the link opens the list scrolled to and focused; each line says where it went ("in Customer pickup" or "on the owner's list to sort (you can still see it here)"). The council's duplicate guard already exists ("Already saved … Save anyway"). Test: mysaved38.

## Dec 19: round 39 + fix 81
- Round 39 (zv187-190, re-test of fixes 79-80): D+ avg 6.95, floor 6.0 (zv187 7.8, zv188 7.4, zv189 6.0, zv190 6.6); 0 of 4 alone, no blockers. Confirmed: the count-in draft survives a reload (zv187), the late-sale steps and next-morning note match bank practice (zv188), Saved by you today found. Found (reproduced): "Lady wants The Book of Hope" saved as "of Hope…"; "hold … for Theo til Saturday" left the name empty (2nd round). Also: half-typed Home box lost when the app closes; clock-out with a drawer still counted in; late sale left out of today's numbers; owner questions not on Home (4th round); time-off asks; wrong-change give-back not tied to the drawer; owner questions/notes not in "Saved by you today".
- Fix 81 (council r81, backed with a change): only a lowercase lead-in ("the book …", "book …", "a book called …") is dropped, so "The Book of Hope" stays. In the hold form, a capitalised word after "for" at the end or before a date word prefills the Name box ("Book Club" isn't taken); "for <name>" leaves the title only when the box still holds that exact name at save. Test: holdname39 (also "A Gift for Mom" stays a title outside holds).
- Fix 82 (council r82, backed with changes): the I need the owner tile on Home shows "N questions waiting", or "🔔 1 answer for you" (highlighted, not by color alone, and in the tile's screen-reader name) until My questions is opened. "Not needed" reads "Closed by the owner"; an answer links to it. The same question already waiting isn't added twice (unless sent as needed today). Test: askhome39.

## Dec 19: round 40 + fix 83
- Round 40 (zv191-194, re-test of fixes 81-82): D+ avg 6.85, floor 6.0 (zv191 6.8, zv192 6.8, zv193 6.0, zv194 7.8); 0 of 4 alone, no blockers. Confirmed: "The Book of Lost Things for Marisol" split right, "1 question waiting" on Home, late-sale box at closing. Found: the same question through Ask a question piled up copies (3 bots); "Your unsent message is back" on a time fix the app wrote (4 bots); "hold X and order Y" in one line saved one hold and lost the order (zv193); Order a book screen doesn't pick out the name; real orders don't tick Day 4; time-off/swap asks have no home; "Friday" read as Dec 25 with no closed-day check.
- Fix 83 (council r83, backed with a change): the owner's list keeps one copy of the same question still waiting from the same person (case and trailing "?" ignored; a "needed today" resend still goes); the Ask box says "You already asked the owner this; it's still waiting under I need the owner > My questions." A message the app wrote (time fix, PIN switch) says "Written for you: check it, then send." and shows no "Maybe already decided" suggestions until it's changed. Words carried from a saved note still say "Your unsent message is back". Test: askdup40.
- Fix 84 (council r84, backed with changes): "hold Iron Flame for Jess till Sunday and also order Onyx Storm" no longer saves one hold titled "Iron Flame and order Onyx Storm" with the order lost. After ", " / "and" / "also", an "order …" part splits off: the hold form shows "Hold: Iron Flame" and a ticked box "Also save order: Onyx Storm" (no sentence to read). Save keeps both for the same customer; one Undo takes both back; unticked saves only the hold. Titles like "The Order of the Phoenix" aren't split. Test: holdorder40.

## Dec 19: round 41 + fix 85
- Round 41 (zv195-198, re-test of fixes 83-84): D+ avg 7.0, floor 5.8 (zv195 5.8, zv196 8.6, zv197 6.6, zv198 7.0); zv196 said yes to running it alone by day 7 if the listed jobs get done; no blockers. Confirmed: time fix + Clock in now, count-in after training, one-line request split, late cash sale at closing, "1 question waiting". Found: "Saved by you today (0)" after a refund decision and an owner question (2nd round); "held till Monday" not read as a hold; order form name/phone wiped after Find it (zv195; not reproduced in the demo, likely the lookup-down save); real orders don't tick Day 4 (several rounds); Schedule has no swap/time-off ask; cash training gate at closing; count-out form shows right after count-in; "Possible duplicate" on a hold + order for the same customer.
- Fix 85 (council r85, backed with changes): Home's "📝 Saved by you today" also counts today's owner questions and written-down decisions, and says what it counts ("(2: 1 question, 1 decision)"). Its page lists them in two short lists with links to where they live (taken-back decisions marked, not counted); with no customer requests it says "No customer requests saved by you today" instead of "Nothing saved". "held till/until/for" and "keep it till" open the hold form. Test: mysaved41.
- Fix 86 (council r86, backed with changes): "Take an order for a customer" (Day 4) now counts the real ways orders get taken: the order form's "Save it as a request" when the book lookup is down (it went through the quick-note path and was never marked as an order: also why zv195's name and phone "vanished", the form had saved and cleared), and a counter request (not a hold) with a title, the customer's name and a real phone or email. A save on a training week that doesn't count says so: "Training: add the name and phone (or a date or deposit) to count as taking an order." Test: ordertick41.

## Dec 19: round 42 + fix 87
- Round 42 (zv199-202, re-test of fixes 85-86): D+ avg 6.95, floor 6.8 (zv199 7.0, zv200 7.0, zv201 7.0, zv202 6.8); 0/4 alone, no blockers. Day 4 order tick, late-sale count-in note, count-in draft through a reload and the Saved by you today count all worked.
- Fix 87 (council r87, backed with changes): Saved by you today showed discount decisions as dollars ("$12.00" for 12%). It now uses the same formatter as Need a decision? (A.fmtSitAmt in away.js) and names the kind of decision. Test mysaved42 (percent and dollars); mysaved41 updated for the kind text.
- zv202's "drawer counts vanished" came from the test driver: the bot sent 4 type commands at once and each command's look renumbered the screen under the others (reproduced: "10" typed as "103"). The driver now runs one command at a time. Typing in the app kept its values through 12 s of sync with no redraw.
- Fix 88 (council r88, backed with changes): "Possible duplicate" (Customer pickup chip and the save message) now needs the same customer AND a title alike: titles are compared lowercase, without punctuation, subtitles, the customer's name and words like hold/order/the; one shared real word (4+ letters), one title inside the other, or a typo of up to 2 letters counts as alike; a request with no title still counts. A different book for the same customer gets a calm "Ruth also has: Hold Babel." instead (seen in rounds 40-42: zv193, zv195, zv199). Test dupflag42.

## Dec 19: round 43 + fix 89
- Round 43 (zv203-206, re-test of fixes 87-88): D+ avg 7.05, floor 6.4 (zv203 6.4, zv204 7.6, zv205 7.2, zv206 7.0); 1/4 alone (zv204 "yes, probably"); no blockers. Machine restarted at the start; bots restarted Postgres and drivers, no data lost.
- Fix 89 (council r89, backed with changes): fix 88 caught zv203's real duplicate ("Fourth wing" vs the hold "Hold Fourth Wing") but the message never named it and listed the other book, so she read it as a false alarm. The save message now opens with the match only: "Dana already has Hold: Fourth Wing (hold until Dec 23). Same book? Tap Undo." (+N more when several; the date only for holds). The Customer pickup chip says "Possible duplicate of: ...". A leading lowercase "order"/"get" and a hold's "Hold" leave the saved title ("order of the phoenix" stays); older hold records show the same way. Hold-form saves get the same first line. Test dupname43.
- Round 43 open: leaving a shift early (zv205), clock-out mid-shift ticks Closing, cash training gate when opening alone (zv204), count-in warning only a toast + no note box at count-in, no-receipt return register steps (zv206), a follow-up note counts as a second decision, removed item back on quick reopen (zv203), discount "how on the register" steps.
- Fix 90 (council r90, backed with changes): an off count-in (and the "last night's late sale" case) now shows a message that stays in the form just above Start my drawer (role=alert, said again each time the amount changes, scrolled into view), with an optional "What happened?" box (200 characters). The note is kept in the half-typed draft, saved on the drawer record ("Counted in: $145.00 ($5.00 short at the start) · Note: ...") and in drawer history, and the draft is cleared on start. The start message now says honestly "It's on the drawer record the owner sees" (no separate alert to the owner exists). zv204's "one change". Test inoff43.

## Dec 19: round 44 + fix 91
- Round 44 (zv207-210, re-test of fixes 89-90): D+ avg 7.15, floor 6.8 (zv207 7.4, zv208 7.4, zv209 7.0, zv210 6.8); 0/4 alone; no blockers. Fix 90 worked for zv207 ("never scolds"); fix 89 worked for zv208 ("Mike already has Onyx Storm. Same book? Tap Undo.").
- Fix 91 (council r91, backed with changes): zv210's first tap on Start my drawer "looked dead". Cause: a background sync redraw waiting for typing to end fired 300 ms after the box lost focus, right after the tap, and wiped the warning that tap showed; it then said "Picked up where you left off". Now: sync.js waits until 1.5 s after the last tap or key (and retries), and never while the warning box is open (data-keepopen); the warning is kept outside the drawing, keyed to the counted total, shown again after any redraw and cleared when a count changes; "Picked up where you left off" only for a draft from before this page load or from before leaving the drawer screen; an empty draft is deleted; "$0.25 less than what should be there". beginner-fixes reads the new in-form warning. Test redraw44.
- Round 44 open: discount "how on the register" steps (zv209, zv203 earlier), refused 15% listed with given decisions without "Not given", "break" matching "break-in" emergency, no break rule, duplicate caught before saving on a card that stays (zv208), cash training gate when opening (zv207, zv204), count-out form after count-in reload, Saved by you today double-listing, live "Short $0.25" beside the total.
- Fix 92 (council r92, backed with changes): a discount "Yes, go ahead" had no register steps (zv209's "one change"; zv203 round 43). It now shows "On the register:" steps checked against Shopify Help (applying discounts) on Dec 19 2026: tap the item, Apply custom discount, Percentage, type her number and Apply, check the total; a wrong one: Edit custom discount, Clear, Apply; the whole sale: ··· > Apply discount > Apply custom order discount; no button: the login needs the "Apply custom discounts" permission, which the owner turns on. Ring up a sale gets a "🏷️ Discount" shortcut and a folded card with the same steps (one list, RING.discount, shared with A.discountSteps). Saved by you today marks a refused amount with a "Not given: over your 10% limit" chip. giftsell32 updated for the fourth shortcut. Test discsteps44.

## Dec 19: round 45 + fix 93
- Round 45 (zv211-214, re-test of fixes 91-92): D+ avg 7.15, floor 6.6 (zv211 6.8, zv212 7.8, zv213 6.6, zv214 7.4); 1/4 alone (zv213 "yes, probably"); no blockers. Fix 92's register steps worked for zv211, zv213, zv214; fix 90-91's count-in warning and note worked for zv212, zv214.
- Fix 93 (council r93, backed with changes): zv213 typed a request and a name on the "A customer wants…" (More room) page, tapped Home, came back to empty boxes. The page now keeps the words, name and phone per person on this device as they type (8 hours), brings them back with "Kept what you typed before you left. Check it, then Save. [Clear it]", and clears the draft only after a save works, a hold saves, or "Finish on the order form". Sign-out clears these drafts (names and phones on a shared device). A page already holding other words offers the old draft ("Use that one instead") instead of swapping it in. Test jotkeep45.
- Round 45 open: duplicate warning before saving, inline (zv213, zv208), "Fix this one" on a saved decision + "already paid?" refund-the-difference steps (zv211), Need a decision? search misses title words ("money"), Clock page "Count the drawer in" link did nothing (zv214), "?" buttons and "Go" links unnamed for screen readers, practice results not announced, live over/short beside the count total (zv212, zv210), cash training before the first opening (zv212, zv207, zv204), lowercase "title name phone" with no "for" (zv213, zv208), Saved requests rows overflow at 360px, discount steps whole-sale first for a stack.
- Fix 94 (council r94, backed with changes): the duplicate warning came only after Save, in a message that faded (zv208's "one change", zv213). On the Home "A customer wants…" box, the More room page and the order form, once the words (4+ letters) and a name or phone are typed, a line that stays and updates as they type says "⚠️ Robin already has Heartstopper 5 (not ordered yet). Same one? See it on Customer pickup ›" (+N more links to the list), using the same customer + title-alike check as fixes 88-89. Save still works; the after-save line and Undo stay as the fallback. Nothing shows for a different book or part of a title. Test duphint45.

## Dec 19: round 46 + fix 95
- Round 46 (zv215-218, re-test of fixes 93-94): D+ avg 7.25 (best average today), floor 6.8 (zv215 6.8, zv216 8.2, zv217 6.8, zv218 7.2); 0/4 alone; no blockers. Fix 93 kept zv215's More room draft through two interruptions; fix 94's line before Save was seen by zv215 and zv216.
- Fix 95 (council r95, backed with changes): "Tap Start my drawer again to keep $147.00" shared its words with the button; zv217 (avoids asking) and zv212 tapped the sentence and thought the button ignored them. After the warning the button itself now reads "Keep $147.00 and start (short $3.00)" ("over $X", or "with the late sale"), in a darker amber look (.btn.keepstart), and the message quotes exactly those words from the same function. Changing a count puts it back to "Start my drawer" (with "Count changed: tap Start my drawer to check it again" when a note is there). 12 drawer tests now click "Start my drawer|and start". Test keepstart46.
- Round 46 open: Home "A customer wants" box loses text when you leave (zv215's one change; More room keeps it), "for tess" / "nora 715…" lowercase names not picked up (zv215, zv217, zv213, zv208), the duplicate line scrolls away from the order form's Save (zv216), "Fix this" on a saved decision + already-paid wording (zv218, zv211), count-out note not shown back on recent shifts (zv218), one "My day" page, refund answer opens with the over-limit line.
- Fix 96 (council r96, backed with changes): zv215's "one change": the Home "A customer wants…" box lost what she typed when pulled away (More room has kept it since fix 93). The Home box now keeps it the same way: per person on this device as typed, back with "Kept what you typed before you left (on this device only). [Clear it]", cleared after a save works, a hold saves, the order form opens (which keeps its own "Unfinished order" draft), or sign-out; dropped after 8 hours. Test homekeep46; all 21 tests that type in the Home box still pass.
- Fix 97 (council r97, backed with changes): names typed all lowercase on a phone were lost ("six of crows for tess 715…" saved with no name, so it didn't count as an order; zv215, zv217, zv213, zv208). Right before the phone, "for tess" (one or two words) is now read as the name "Tess", unless a word is a relative, group, time or occasion ("for mom", "for book club", "for christmas"). A word that is also a name ("for hope") is never guessed, and neither is a lone word after a number ("percy jackson 6 nora 715…"): the save message asks 'Is "nora" the name? Yes' in one tap. A guessed name says "for Tess" with a '"Tess" is not a name' tap that puts the words back. Taps are recorded on the request (nameFix). The training line names what's missing ("add the customer's name"). Test lowname46.

## Dec 19: round 47 + fix 98
- Round 47 (zv219-222, re-test of fixes 95-97): D+ avg 7.35 (best average yet), floor 6.4 (zv219 6.4, zv220 7.8, zv221 7.6, zv222 7.6); 0/4 alone; no blockers. Fix 95's "Keep $155.00 and start (over $5.00)" was read right by zv220 and zv222; fix 96 kept zv219's Home box through close and reopen; fix 97 read "for dev" and "for tess", and zv221's "Is "nora" the name? Yes" fixed it in one tap.
- Fix 98 (council r98, backed with changes): zv219's "for gran" was guessed as a name, and '"Gran" is not a name' left no name and no link. The button now reads "Not a name? Fix it" and asks "Whose name is it under?" right in the message (Enter saves; empty, Escape or timeout change nothing). The real name is saved, with "(for gran)" kept in the title; all-lowercase names get capitals, others stay as typed. "gran", "nan", "grams" never become names. zv220's "hold the women for hope 715…" now fills the hold form's Name box with "Hope" to check, and the title saves as "the women". Test lowname46 (extended).
- Round 47 open: Day 4 "Take an order" ticks from a quick request (zv222, zv219), "Balanced" at count-out doesn't say the drawer is still under the float from the start (zv222), "what's left" split across two long pages (all 4), More room doesn't carry the Home box words (zv219), same book for two customers not grouped (zv221), duplicate warning before save could offer "Save another copy / It's the same one" (zv221), save message too long (zv220), live over/short line before Start (zv220), unlabeled summary button after count-out (zv220), "Last week's same day" box needs its hint (zv222).
- Fix 99 (council r99, option A with changes): "Take an order for a customer" ticked from zv222's quick "dune for mom" with no word about it, so it read as passing Day 4 (which wants 3 full orders with date and deposit), and zv219's count went 1 → 0 → 1 with no reason. The job now always says what ticked it ("Ticked by your saved request: dune for mom · Amal."), what a full order adds when missing, and "Full orders for the Day 4 check (needed-by date and deposit): N of 3" on its own line; when not ticked it says why ("has no customer name now. Add it on Customer pickup."). Test ordersay47.
- Fix 100 (council r100, backed with changes): zv222 counted in $148 of a $150 float with a note; at count-out "✅ Balanced" and "Leave all $148.00" never said the drawer was still $2 under, so she worried it looked hidden or the next person would be blamed. When less than the float stays, the result and the toast now say "Balanced for your shift" and, in short sentences, "The drawer is still $2.00 under the $150.00 float. This is the same as when your shift started. Your note is with the owner. The next person counts in $148.00. Nothing more to do." (or "It is on the drawer record the owner sees" when the start was full). Test underfloat47; 16 drawer tests still pass.

## Dec 19: round 48 + fix 101
- Round 48 (zv223-226, re-test of fixes 97-100): D+ avg 7.55 (best average yet), floor 6.4 (zv223 6.4, zv224 8.4, zv225 7.8, zv226 7.6); 0/4 alone; no blockers. Fix 100 read right by zv224 ("Balanced for your shift… still $4.00 under… Nothing more to do"); fix 99 answered zv223 and zv225 ("Ticked by your saved request… Full orders: 1 of 3"); fix 98 read "for joy" into the hold form for zv224.
- Fix 101 (council r101, backed with changes): zv223 (floor) fixed a wrong guessed name ("for sam", really Jess) with fix 98's button and got "wimpy kid 3 (for sam) · Jess"; and "Saved by you today" only had Remove, so he removed and retyped everything. Now the save message offers "Wrong name? Change it": the box starts with the guess selected, typing replaces it, the old name stays out of the title, and '"sam" is part of the title' is the other way out. Every name change says "Saved for Jess: …" with an Undo (zv226 read "Fixed:" as a scolding). "Saved by you today" rows have Fix before Remove, opening the same form as Customer pickup (history + undo). Tests lowname46 (updated) and minefix48.
- Round 48 open: different volumes flagged as duplicates ("spy x family 12" vs "13", zv225: risk of removing a real request), two progress lists disagree (What I can do vs first days, zv225), "Last week's same day" box confuses new staff at count-out (zv224, zv222), live over/short line before Start/Finish (zv226, zv220), "within limit ✓" on a short drawer looks all-fine (zv226), "for grandma" no inline name ask (zv223), stacked save messages each with Undo (zv225), "Put that back" stays forever (zv223), first-days page opens with a comic on phones, lowercase titles.
- Fix 102 (council r102, backed with changes): zv225 saved "spy x family 12" and "13" for Tran; 13 was warned while typing, told "Same book? Tap Undo", and both were chipped "Possible duplicate of" beside Remove, so a real volume could be removed. Different volume numbers (standalone 1-3 digits, after vol/book/#; "012" = "12"; years and "x2" are not volumes) with the rest of the title the same are now different books: no warning or chip, just "Tran also has: spy x family 12". Test volnum48.

## Dec 19: round 49 + fix 103
- Round 49 (zv227-230, re-test of fixes 101-102): D+ avg 7.2, floor 6.0 (zv227 6.0, zv228 7.6, zv229 7.6, zv230 7.6); 0/4 alone; no blockers. Fix 101's Fix on Saved by you today was used by zv228 and zv230; fix 102 kept "jjk 7" and "jjk 8" apart for zv227.
- zv227's "a Remove came back after closing the app right away" was checked on the same playtest store (Remove, then reopen at once): it stayed removed. Not reproduced; the bot's first tap on "Remove it" had missed (screen renumbered), which may explain it.
- Fix 103 (council r103, backed with changes): leftovers from fixes 97-102. 'Is "rob" the name? Yes' left the title "the women for" (zv228): the "for" goes too. '"amelia" is part of the title' left "Saved for no name" and the request fell to the owner's notes (zv229): it now says "Title fixed: a gift for amelia. Who is it for?" with the box open and empty. "jjk9" next to "jjk 8" is volume 9 (zv227's three false duplicates); "v9", "vol9", "#9" always, other glued words like "x2" never. Typed lowercase names get a capital on every word. Tests lowname46 and volnum48 (extended).
- Round 49 open: over-limit drawer short closes with the note optional and "Nothing more to do", and the scorecard shows an explained short as a plain miss (zv230); no way to add a needed-by date to a saved request ("make it a full order", zv227); "for rob"-style words outside "for X phone" ("jjk 8 ana 715…" asked, fine; comma lists), stacked long save messages (zv227, zv228), what's-left list buried (zv228, zv229), clock-in from the drawer doesn't come back (zv228, zv230), drawer-rule link opens the general list (zv230), Ring up a sale chip opens all sections (zv229).
- Fix 104 (council r104, backed with changes): zv230 ($6 short, limit $5, "make sure I'm not blamed unfairly") wrote a note, yet the week scorecard showed a plain miss. Code check: fix 75's "off but explained" rule read the session's `note`, but the drawer saves `outNote` (before Finish) or `staffNote` (after), so real notes never counted (its test used the made-up field). The scorecard now reads all three, and whatifs11 uses the real field. With no note and off past the limit, the result says "Please explain: off by more than $5.00 … The owner sees this shift with or without a note." and drops "Nothing more to do" until a note is written. The drawer rule is shown right on the result (it linked to the general decision list). Test offnote49; 19 drawer and week tests pass.

## Dec 19: round 50 + fix 105
- Round 50 (zv231-234, re-test of fixes 103-104): D+ avg 7.1, floor 6.2 (zv231 6.2, zv232 7.4, zv233 7.4, zv234 7.4); 0/4 alone; no blockers. Fix 104 worked for zv232 ("1 off but explained honestly (counts as done)", rule shown on the result); fix 103's "jjk9" vs "jjk 8" and "for rob" were right for zv231; "Wrong name? Change it" fixed Sam -> Samira Ali in 4 commands for zv233.
- zv231: an undone save still showed on that phone right after reopening (the server and a new device were right). Reproduced once in the driver; it corrected itself within about 2 minutes; not reproduced in a separate script. Left open: needs a closer look at sync on reload after an Undo.
- Fix 105 (council r105, backed with changes): "dog man 5 for grandma 715…" (zv233) saved with no name and no button to add one. Every save with no name now offers "Add the name" ("Who is it for? (the person picking it up: …)"); relatives stay in the title as a note. And a saved request can become a full order in place (zv227, zv231, zv233): the Fix form shows Needed by and Deposit taken with the name, phone and title, with the same history and "Put that back". Test fullorder50; lowname46 now clears old messages between saves.
- Round 50 open: count-in over the float shows "Balanced" and sends the extra to the deposit unlabelled (zv234), cash deposit taken after count-out with no warning (zv234), live expected-vs-counted line at count-out (zv232, zv234, zv226, zv220), "owner's rule" is a starter (label it the same everywhere, zv232), clock-in/drawer point at each other (zv234, zv228), stacked save messages each with the same buttons (zv231, zv227), "a gift for amelia" guessed without asking (zv231), titles stay lowercase, "on the owner's list to sort" shown for requests with a name and phone (zv233), paid time rounding vs clock minutes (zv232).

## Dec 19: round 51 + fix 106
- Round 51 (zv235-238, re-test of fixes 103-105): D avg 6.6, floor 6.2 (zv235 6.8, zv236 7.2, zv237 6.2, zv238 6.2); 0/4 alone; no blockers. Fix 105's "Add the name" worked in one tap for zv235 (Lena Ortiz) and the Fix form made jjk 9 a full order with date and $10 deposit; fix 103 kept "jjk 9" and "v10 jjk" apart; fix 104's "Please explain" and rule showed for zv236 ($9 short).
- Fix 106 (council r106, backed with changes): zv237 fixed "a wish for joy" by hand to "A Wish for Joy · Tom Vue", then tapped the still-open 'Is "joy" the name? Yes', which overwrote Tom Vue with "Joy". A save pop-up's name buttons now act only while the request is exactly as saved (name, title, edit count); otherwise they say "Already fixed: saved for Tom Vue: A Wish for Joy." A hand fix closes that request's save pop-up. The ask gets a real "No, it's the title": the word stays and "Who is it for?" opens. Test stalename51.
- Round 51 open: Day 4 "Take an order" names a request that isn't the full order and says the date and deposit are missing when another request has them (zv235, zv238); Customer pickup lists a request with a date and deposit under "not ordered yet" and offers "picked up" (zv235); "Fixed:" leaves out the date and deposit, and "(was: )" can be blank (zv235); note box labelled "(optional)" when the rule needs one, and "about $150" when expected is exact (zv236); "All store rules" page doesn't list starter rules (zv236); deposit after count-out typed twice (zv238); visiting Check in a delivery ticked the job (zv237); same request listed twice on Customer wants (zv235, zv237); two "what's left" pages (all 4); count-out bill entries lost once right after Start (zv236, unconfirmed); reopen right after a fix showed the old title once (zv237, like zv231's undo).
- Fix 107 (council r107, backed with changes): the Day 4 "Take an order" line named zv235's newer partial request ("v10 jjk") instead of the full order (jjk 9 with date and $10), and told zv238 his deposit was missing ("Needed-by date and deposit not added yet: use the order form") when only the date was ("No rush"). It now names a full order first, says what the named request has ("It has the $10.00 deposit."), and only what's missing, pointing to Fix (Customer pickup or Saved by you today) instead of the order form. Test ordersay47 (extended).

## Dec 19: round 52 + fix 108
- Round 52 (zv239-242, re-test of fixes 106-107): D+ avg 7.2, floor 6.8 (best floor today; zv239 7.6, zv240 6.8, zv241 6.8, zv242 7.6); 0/4 alone; no blockers. Fix 106 held: zv239 fixed a request while its save pop-up was up and nothing undid it; "No, it's the title" let her add Kim Lo. Fix 107 named the full order with its date and deposit for zv239 and zv240, and said "No rush does not count" for zv240's deposit-only order.
- Fix 108 (council r108, backed with changes): zv241 (ex-accountant) double-tapped "Finish my drawer" with nothing typed and it kept a $0.00 count, "$150.00 short", with no way back. An all-empty count is now never kept ("every bill and coin box is empty… 0 if none"). Over the limit says "Counted $156.00, expected $150.00: $6.00 over (more than the $5.00 limit)" (it said "about"), and a note is needed before Finish ("Don't know why" is fine; label "needed if off by more than $5.00"; zv236, zv241). After Finish, "Typed it wrong? Recount (until 9:12 PM)" once for 15 minutes, before late cash or the next count-in; the first count and both times stay on the record and the result says both. Test emptyout52; 20 drawer and week tests pass.
- Round 52 open: "No, it's the title" keeps the title as typed ("babel for hope") with no way to trim it there, and "Who is it for? (the person picking it up: babel for hope)" reads as the person (zv239); Undo on an older pop-up doesn't name what it took back, and the other pop-up still says "Jo also has" (zv242); "It's here: picked up" on requests not ordered yet (zv240, zv242, zv235); "I did Day 4 alone" sends with no check and no take-back (zv240); "No rush" lost from the saved request and not counted (zv240); Day 4 "Still to do" and scorecard don't show full orders 1 of 3 (zv240); "Ring 5 sales with someone beside you" ticks on a tap with no sales (zv242); self-ticking boxes look tappable (zv242); "Fixed:" leaves out date and deposit (zv239); three wordings of who owns the drawer rule (zv241); "What I can do" shows the drawer Not started after doing it (zv241); save pop-up too long (all).

## Dec 20: main merged in, round 53 + fix 109
- Main (20 commits: Guide me in Shopify POS, Fill my Amazon cart, special-order tracker and plans, shipping in the order cost, one-off weight) merged into the batch; 18 overlapping files resolved keeping both sides. Guide me in Shopify POS is under More with a Learn this; pos-api is in go-live's no-verify list; orderrules.js regenerated; 1,456 screen checks pass.
- Round 53 (zv243-246, re-test of fix 108 plus the new POS guide): avg 7.65 (best yet), floor 6.8 (zv243 8.2, zv244 6.8, zv245 7.6, zv246 8.0); 0/4 alone; no blockers. Fix 108 held: two empty Finish taps kept nothing, $105 was caught as $45 short, the recount fixed it and showed on a second device (zv243); $8 over asked for a note (zv245).
- Fix 109 (council r109, backed with changes): zv245 (second job, tired) counted in, closed and counted out never clocked in (as did zv236; zv228, zv230, zv234 bounced between drawer and clock). The drawer now has "Not clocked in yet… Clock in now" that clocks in right there and stays on the drawer ("Clocked in at 4:12 PM"; a shared PIN tablet goes to the clock page). Starting the drawer clocked out pauses once: "You're not clocked in, so this time isn't counted yet. [Clock in now] / Count without clocking in" (staff and leads). A drawer counted clocked out says so on the record. Test clockfirst53.
- Round 53 open: three different no-receipt answers (POS guide "ask a manager", decision card store credit up to $25, What I can do) and the guide's rule has no days while the card says 30 (zv244; store policy is the owner's, starter awaiting confirm); Store rules page empty while training sends people there (zv244, zv241, zv236); owner question cut at 120 characters (zv244); "Done right?" shows a raw "function not deployed" (zv244, test setup); recount keeps the old note (zv243); "Tell the owner now" says two things (zv246); "It's here: picked up" on unordered requests (zv246 and 3 earlier); "with someone watching" ticks itself (zv243, zv245); what's-left page not printable and long (zv245, zv246).

## Dec 20: Household money, Business plan + Get loan-ready merged in, round 54 (owners) + fix 110
- Main (Household money, PR 167) and PR 168 (Business plan, Your building, Get loan-ready) merged into the batch. Household money joins the owner-only private areas (sync waits for supabase/household.sql, like payroll), the Money tiles, the one-paste SQL and CI. 1,504 screen checks pass.
- Round 54 (zv247-250): four OWNERS on the five newest owner screens (Social media and website from the open PR 166 was loaded in a local test copy only, not pushed). avg 5.0, floor 4.0 (zv247 6.0, zv248 5.0, zv249 5.0, zv250 4.0); "trustworthy with my data" 4, 3, 5-6, 2. Good: Real income answers in one plain sentence with the tax lines shown (checked by hand), the marriage answer is plain, Get loan-ready adapts to the purpose and its score teaches what lenders weigh, the printed plan looks professional, posts need the owner's OK by default.
- Fix 110 (council r110, backed with changes): 3 of 4 owners lost typed answers. Each box saves when you leave it and the screen redraws, which happened in the middle of the move to the next box, so the next box was replaced and the keys went nowhere; and the box still being typed in when the app closed was never saved. App-wide now: the redraw waits for the move to land and puts the person back in the box with its text and cursor; a box being typed in saves after a 2-second pause, when the app is hidden, and on close or reload. Test keeptyping54 (fails on the old code: 5 of 8).
- Round 54 open (worst first): Business plan, Your building and Get loan-ready keep everything on one device only (zv247, zv248, zv250; two co-owners can't share it; needs an owner-only shared area like Household money); Your building "Own or rent?" never saves ("Something in that entry doesn't fit", zv248, zv250) and so the printed plan's building section says "To follow" though the roof was entered (zv248); no "No website yet?" path, the Website screen needs GitHub (zv249, blocker; PR 166); no grants link though Your building says "check Grants and programs" (zv248); a $8,400 repair can only be "A building or big renovation" and silently gets 20 years, and the amount box showed $25,000 while the payment used $8,400 (zv248); the plan's words and numbers disagree with no warning (3 years vs 20, zv248); three plan progress counts disagree (zv248, zv250); Real income shows "-$1,400 short" before asking for profit (zv250); child's birth date didn't save on Life events (zv247, maybe driver); numbers typed three times (Household -> Get loan-ready, zv247); no "partner pays half this bill" (zv247); Instagram post saved without a photo, no warning (zv249); staff "may answer comments" starts on (zv249); "not switched on" banner vs "on" tick (zv249); furnace 1996 shown as "about 2024 (0 years left)" (zv250); jargon (DSCR, coverage, Schedule C lines); a visible "Saved" mark per box (council: next).
- Fix 111 (Dec 20, coordinator relay of round 54's open list; bugs, not direction): (1) "Own or rent?" never saved for zv248 and zv250: the app was right; the test bridge sent a plain string to a json argument as text ("Token own is invalid"), which PostgREST doesn't do; tests/data-safety/bridge.js now sends json arguments as JSON. (2) A system marked Poor with a cost and no year is due now ("Coming due: roof (now, about $8,400)") and the plan prints the building notes; a system past its usual life says "past its usual life: plan for it now", not "0 years left" (zv250's 1996 furnace). (3) Business plan, Your building and Get loan-ready follow the owner's login, owner only (sync.js PLANS, gate owner_doc+private_doc('loanready')); every SQL part now carries one full private_doc/owner_doc list (rentals.sql had dropped compare and checkup, so they never left the device); stays on the device until household.sql of Dec 20 runs, and the screens say which. Tests: privacy-test.sql (CI sql-apply), tests/data-safety/plans-test.js (local DB: second owner device gets it, a manager's device and the database never do), bizplan/capital tests updated. Website "No website yet?" path is PR 166's (its thread was sent the findings).

## Dec 20 night: main merged in (Social media and website hub), round 55 (owners) + fix 112
- Main (PR 166 Social media and website hub, PR 172 "No website yet?" simple store page) merged into the batch; six files resolved keeping both sides (hub tile under More with its tile gate, website fact links); social-hub.sql in the one-paste file and CI SQL; hub, website and function tests in CI; help and lessons for both screens. 1,520 screen checks pass.
- Round 55 (zv251-254, owners re-testing fixes 110-111 and the website path): avg 5.65 (up from 5.0), floor 5.2 (zv251 6.2, zv252 5.6, zv253 5.2, zv254 5.6). Fix 111 held: the plan, building and loan numbers matched on a second device (zv251, zv254) and "owner only" wording built trust (zv251, zv253).
- Fix 112 (council r112, backed with changes): Get loan-ready and Household money draw after reading their numbers, so a redraw (a save, or the account sync since fix 111) put back open sections, typed text and focus before the screen existed: "What to gather" folded shut and the tick didn't count (zv251), fast Tab typing lost about 7 numbers (zv254, zv253). The screen drawer now waits for such a screen (1.5 s at most) before putting them back. Test asyncredraw55 (fails on the old code).
- Round 55 open (worst first): no way to put the simple website online from a phone, only download + drag or GitHub (zv252, blocker for phone-only owners); "Is it up?" always says "Not answering" because the app's own content policy blocks the check (zv252, bug); no way to update the page once an address is saved (zv252); loan screen jargon (DSCR, coverage, Schedule C lines) before plain words, and the "?" is about other things (zv253, zv251, zv254); household bare minimum and tax set-aside don't reach loan coverage, so the loan screen says "room to spare" while Household money says $98 left (zv254, zv253); two monthly tax set-asides ($882 vs $2,647 until April) without saying why (zv254, zv247 earlier); two paper lists disagree (Get loan-ready 6 of 12 vs plan 0 of 11) and the loan amount isn't shared (zv251); no "add a repair" on Your building (zv251); federal and Wisconsin tax lines can't be traced step by step (zv254); website setup shows "null" as a label and refuses an address without https:// (zv252); store phone can't be left off the page (zv252); Get loan-ready "Ways to fund" rows have no words for a screen reader (zv254); "Get loan-ready" vs "Loans and capital" names (zv253).
