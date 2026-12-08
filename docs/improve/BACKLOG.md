# Improvement backlog (ranked)

Each run takes the highest `ready` item (see [LOOP.md](LOOP.md)). Ranking: what most helps a new owner or new hire
actually use the app (CORNERSTONE, FEEL), weighted by how sure we are it is a real problem, divided by size.
Every item says where it came from, so it can be checked. Re-rank when Christian says something new.

Status: `ready` (a run may do it) · `needs Christian` (waiting on his answer, secret or signature; runs only
prepare it) · `after merge` (only makes sense once merge day lands) · `done`.

## Ranked

| # | Item | Why it matters | Source | Status |
|---|------|----------------|--------|--------|
| 1 | **Merge-day bundle.** Combine open PRs 79-102 into the merge-day PR (like #69 did), one PR at a time in number order, resolving `sw.js`, `index.html` vs `later.js`, `why-data.js`, `site-check.yml` and one-paste SQL clashes; CI green. Slices: ~~79-83~~ (done Dec 8), 84-88, 89-93, 94-98, 99-102, then 104-105 (opened Dec 8). Close nothing; Christian merges. | 24 PRs each pass alone but touch the same files; merging them one by one by hand is a day of conflicts. STAGES: one merge day. | GitHub PR file lists, Dec 8 | ready |
| 2 | **Weave Christian's own lessons into the tutorials.** His Dec 7 talks became 120 story cards (14 locked) (`/mnt/project-files/whats-your-story/christian-first-stories.md`, each with a lesson and an "App can help with" line) plus riffs on seasons and events, snow and foot traffic, heating costs and neighbors, what the store will and won't carry, social posts that call people out, and politics. Slices: **a)** map every card and riff to the lesson, guide or screen it teaches, and to the evidence that backs or contradicts it (the private project-files folder (`improve/christian-lessons-map.md`; kept out of this public repo)); **b)** wire the unlocked cards into "Owners who lived it" (`app/stories-data.js`) and a short "From the owner" box in the matching lesson, staff by role only and never by name, with a flag where the textbook disagrees; **c)** a seasons and local-events lesson once evidence round 2d is done; **d)** politics and public-figure only in the form the council verdict allows (evidence round 2e, no labels, never blocks). LOCKED cards are never used. The card wording is still a draft for his OK, and the repo is public, so 2b waits until he OKs which cards go in the app (needs Christian). | WHY RULE: training gives his own specialist reasoning; CORNERSTONE: the know-how lives in the app. He asked for it on Dec 8. | whats-your-story; evidence-base 2d/2e; ideas-to-check | a: done Dec 8 (map in private project files); b: needs Christian (which cards may go public); c, d: after the evidence rounds |
| 3 | **Whole-app walk as a brand-new hire.** Script a Playwright walk in New mode for each role (front desk, manager, owner) through the combined app: every tile opens, has "?" help with a why, a Learn-this step, no jargon on the first screen, nothing hidden without a reason. Turn finds into backlog items. | CORNERSTONE says a new employee finds every how-to inside the app; the cross-check's top item was a real new-hire test. This is the stand-in until a real hire tries it. | ai-cross-check #1; handover-ramp | after 1 |
| 4 | **Learn-this + why lines for the newest screens** (PRs 92-102: rental money, rule what-ifs, used books, fair and clear, time back, scan-in day, staying safe, phone day-off, change line, your units). Check each has a `why-data.js` line, "?" help and a short Learn-this. | WHY RULE + tutorial coverage audit only covered screens up to PR 67. | backroom-learn; why-behind-tasks | after 1 |
| 5 | **Front desk shows fewer things.** Check the combined Front desk against the critique (17 tiles, 5 "customer wants" doors, 4 competing Start-heres) after PR 82; trim what's left by moving to "More", never deleting. | Critique top item 1; FEEL principle. | critique-dec6 | after 1 |
| 6 | **Early-access label on time clock + payroll.** Until hosted backups run, show a calm "early access: keep your own copy" note on payroll screens and the "Not done yet" list. | Cross-check #3; no database backups have ever run. | ai-cross-check; security-review | ready |
| 7 | **Labor rules as a state setting.** `shifts.js` hard-codes Wisconsin overtime/break rules. Move them behind a store state setting (Wisconsin default), with the rule's source shown. No new states' rules yet. | Cross-check #5; multi-store product. | ai-cross-check; app/shifts.js:18-22 | after 1 |
| 8 | **Paused files offline (E8).** Make sure lessons, guides and the handbook open with no internet on the shared tablet. | Rural DSL target; critique leftover. | critique-dec6 | after 1 |
| 9 | **Move art briefs out of the published app (E5).** `app/art/sets` (434 MB of briefs) is published under `app/`; PR 82 moves it to `_art/sets`; confirm nothing still links there and the site build is smaller. | Load size on DSL; repo weight. | critique-dec6 | after 1 |
| 10 | **Code tidy step 4** (only after PR 91 is in): format the remaining files, one shared helper kit for today/money/role checks, `site-check.yml` uses `npm test`, product-fix imports rules from `functions/_shared`. One slice per run. | "If anyone critiques my code, I want it sexy." | code-style; docs/CLEANUP-PLAN.md (PR 91) | after 1 |
| 11 | **Dependabot bumps** (PRs 1, 2, 4, 52-56: Capacitor 9, actions checkout/setup-node/upload-artifact/setup-java). Test each on a scratch branch; fold the safe ones into the batch, note any that break the Android build. | Stale actions break CI eventually. | GitHub | ready |
| 12 | **Long-lesson check.** Measure every lesson's words and phone height after PR 82's gem-first change; list any over ~600 words without a gem summary at the top. List only; Christian decided complex guides may stay complex. | Critique: Insurance lesson 1,486 words. | critique-dec6 | after 1 |
| 13 | **Purpose-rule audit of comic stills.** For each lesson still, one line: what it teaches. Flag ones that teach nothing for Christian to keep, change or cut. | PURPOSE RULE (Dec 6). | MEMORY.md | after 1 |
| 14 | **Evidence boxes stay graded.** After merge day, every lesson's evidence box has graded sources (the go-live check). Add any new lesson's sources to the grading. | WHY RULE: checked evidence. | evidence-base | after 1 |
| 15 | **Hosted database backups.** Code is ready (PR 90); needs the 3 GitHub secrets in `docs/BACKUPS.md`. Runs keep the step list current and remind in the Friday digest. | No backups have ever run. | security-review; PR 90 | needs Christian |
| 16 | **Go-live workflow secrets** (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`) so PR 79 applies the SQL by itself. | "Back end runs automatically." | PR 79 | needs Christian |
| 17 | **Shopify fixer rules** (tax-off, same ISBN two prices, Book Depot compare-at is cost, margin floor). Proposed, not built. | Catches the Dec 7 data problems going forward. | shopify-price-tax-check | needs Christian |
| 18 | **Humor before/after** on the 212 comic lines. | Critique tone pass. | critique-dec6/humor-before-after.md | needs Christian |
| 19 | **Front desk Learn-this stills** (5 counter lessons have text, pictures pending; art QA rule applies). | Comics teach the lesson. | front-desk-learn | needs Christian (art runs in ChatGPT, his account) |

## Done

(Runs move finished items here with the date and commit.)

- 2026-12-08: item 2a, map of 120 story cards + 3 riffs to lessons and evidence rounds (private project files, `improve/christian-lessons-map.md`).
