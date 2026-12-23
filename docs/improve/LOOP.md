# Improvement passes: how each run works

Christian asked (Dec 8 2026) for spare usage to go into regular passes that refine Downtown Stube toward its
goals without him driving each one. This file is the standing instruction for every run. The ranked list of
what to work on is [BACKLOG.md](BACKLOG.md); what each run did is in [LOG.md](LOG.md).

## Schedule

Twice a day, 1:43 PM and 9:43 PM Central, in the "Run regular self-improvement passes on the app" project thread
(Christian, Dec 8: "polish this thing up as much as possible, repeatedly, on cycles, and often"). Each run is still
one small, finished thing.

## The shape: one batch toward merge day

Christian works in stages (ideas flow, then merge day, then use it for real, then the next burst). So runs do
not trickle reviews at him. Everything a run builds lands in **one draft pull request** on the branch
`claude/project-thread-ohphyp`, the "merge day" PR. On merge day he reviews and merges that one PR.

- While the batch is open, runs stay quiet. They update the thread's checklist, not his inbox.
- The Friday evening run posts one short digest: what the batch now holds, and what is waiting on him.
- A run speaks up on another day only for something broken or urgent (a failing check on main, a security issue).
- **Batch full:** once the batch holds 20 finished items, runs stop building and only refresh and re-test it,
  until he holds merge day. Then a new batch starts from the new `main`.

## Each run, step by step

1. **Read** `BACKLOG.md`, the last 3 entries of `LOG.md`, and project memory index for anything new since the last
   run (new rules from Christian win over this file).
2. **Refresh:** fetch `main` and the open PRs. If the merge-day branch is behind, bring it up to date first.
3. **Health sweep (10 minutes at most):** run the fast checks (`node tests/why-notes-test.js`,
   `node tests/guides-test.js`, `node tests/why-test.js`, `node tests/e2e-smoke.js` when the app changed, and `node tests/playtest/fixes-test.js` once PR 109 is in). A new
   failure goes to the top of the backlog as a bug.
4. **Pick ONE item:** the highest-ranked item marked `ready`. Skip items marked `needs Christian` or `after merge`.
   Big items are cut into slices; do one slice.
5. **Build it** the house way: `STYLE.md` / `docs/ARCHITECTURE.md` once PR 91 is in; new modules go in
   `app/later.js` once PR 82 is in; every new or changed screen keeps its `why-data.js` line, its "?" help and a
   Learn-this step (CORNERSTONE + WHY RULE); bump the `sw.js` cache and list new files in SHELL.
6. **Self-check:** run the tests that cover what changed, plus a phone-size screenshot of any screen touched.
   Read the diff once as a stranger would. Check it against the rules below. If it doesn't pass, back it out and
   log why rather than leave half work in the batch.
7. **Record:** tick the item in `BACKLOG.md` (or update its slice), add a dated entry to `LOG.md`
   (what, why, tests run, anything unsure), commit, push, and update the merge-day PR body's table.

## Rules every run keeps

- **Nothing outward without his OK:** never merge, buy, post, email, message a vendor or customer, change Shopify or
  any live data, apply SQL to the live database, or add or change secrets. Prepare it and list it for him instead.
- **Refine, don't invent:** runs improve what exists toward his written rules (CORNERSTONE, FEEL, WHY, PURPOSE,
  STAGES, Christian's critique calls). A new feature idea goes to `/mnt/project-files/ideas-to-check/IDEAS-TO-CHECK.md`
  for the council check, not into code.
- **His calls stand:** mentors stay elite but friendly; complex guides may stay complex unless made into a gem;
  he writes the Midwest owner stories himself; quests off for new stores; book margin 50%, tabletop ~40-47%.
- **Purpose rule:** no decorative art, jokes or copy that doesn't serve the lesson.
- **Small:** one item, a diff a person can review in a few minutes. Never skip, weaken or delete a test to get green.
- **Privacy: this repository is public.** No customer or staff names, family, health or money details in code, commits or PR
  text. Christian's story cards and anything from his private files stay in `/mnt/project-files/` until he OKs a card for
  the app, knowing it becomes public.

## Priority note (Christian, Dec 10)
He keeps finding bugs on his phone himself. Until he says otherwise, every run spends its build slot on backlog 2.5 (phone sweep: confusing displays, scroll jumps, empty screens, scanning) unless something on main is broken. Each fix ships with a test that would have caught it.

Update (Dec 10, afternoon): backlog 2.4 (beginner blockers: real-register cash sale, surprise delivery, deposit prompt) goes before 2.5.


## Evidence + council rule (Christian, Dec 12)
"They need to find 1 way to improve the game with evidence on how it should improve, and give those suggestions to our council of AIs." The "game" is the app itself (it plays like running a store). Each pass:
1. From the latest bot round, pick ONE improvement.
2. Back it with evidence: the evidence base (evidence-data.js and the project's evidence notes) first, outside research if needed.
3. Send the proposal and its evidence to the AI council (the council skill: neutral ask, critique round, referee) for a verdict: build, change, or drop.
4. Log the proposal, evidence and verdict in LOG.md (and the run folder in project files).
5. Build only what the council backs, into PR 103. Anything that changes the product's direction waits for Christian's pick.
One item per pass.
