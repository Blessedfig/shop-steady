# Improvement passes: log

Newest first. One entry per run: date, item, what changed, tests run, anything unsure.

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
