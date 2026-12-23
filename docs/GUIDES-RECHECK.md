# Keeping the how-to guides current

Vendor and app sites move their buttons and forms all the time. The guides in `app/guides-data.js` stay
trustworthy three ways:

1. **Every guide shows when it was last checked.** After 60 days the app shows it in mustard with
   "Sites change often, so a button may have moved." (`STALE_DAYS` in `app/guides.js`).
2. **Anyone can tap "This looks different now"** on a guide and say what moved. The owner sees those notes at
   the top of How-to guides and ticks them off once fixed.
3. **A monthly re-check** (a scheduled Claude session, 1st of each month) does the steps below and opens one pull
   request for the owner's OK. A GitHub Action (`guides-check.yml`) also checks every link monthly.

## The monthly re-check, step by step

1. Start from the newest app branch (`main` once the app PRs are merged). Make a branch `guides-recheck-YYYY-MM`.
2. Run `node tools/guide-sources.js` for every guide's pages, steps and open questions.
3. For each guide, read its source pages on the live site (the vendor's own pages only, never a third-party copy).
   Compare each step, click path, field name, fee, phone hours and email address with what the page says now.
4. If a step is still right: set that guide's `checked` to today's date (replace the shared `CHECKED` with a literal
   date for that guide only).
5. If something changed: fix the step, cite the page in `sources`, set `checked` to today.
6. If a page can't be read (blocked, login, PDF won't open): leave `checked` alone and add a line to `unsure` saying
   what could not be confirmed. Never guess.
7. Rules that never change: the vendor's online sign-up form comes first, email only as the fallback; no stored
   passwords or auto-login; the owner prepays new vendors (leave credit sections blank); no keys in the repo.
8. Run `node tests/guides-test.js` (needs the app served; see the top of the file) if present, then open one pull
   request titled "Guides re-check (Month YYYY)": a short table of guide, what changed, and what could not be
   confirmed. Nothing is merged without the owner's OK.

## Grants, loans and the people who hand them out (same monthly pass)

1. `app/find-money-data.js`: open each `src` page and confirm the name, phone and email of every person. People change
   jobs often. Fix what moved, then set `CHECKED`. If a page can't be read, leave the row's facts alone and say so in the
   pull request. Never fill in a name from a search result or a guess.
2. `app/opps-data.js`: open each `link`, confirm the amount, who can apply and the deadline, then set `OPPS_CHECKED`.
   Entries with `est: true` hold last year's dates: swap in this year's and drop `est` once they are posted.
3. The screens warn owners by themselves when the date is more than 60 days old.
4. Run `node tests/find-money-test.js`.
