# Run the store in a week

Christian, Dec 10 2026: "If it can be ran by anyone coming in, we succeed."

Someone with no retail experience learns the store one area a day, passes a check each day, practises in
practice rooms, and on day 7 runs the day alone with the owner on call. A scorecard grades the week.

- `app/runweek.js` adds the First days track `week` (SSRamp.TRACKS.week), so "Do this next" and the plan page work as
  for any new hire, and these screens:
  - `#/runweek[/plan id]`: today's check with a mentor line, "I had to ask the owner" (with what was asked; it also
    goes to the Teach your store asks), "Helped a customer", daily pass checks (managers mark Passed / Not yet with
    optional counts on day 1 and day 4), the solo-day grade (owner calls and drawer limits set when the week starts),
    the scorecard, and sharing.
  - `#/room/sale` ("First sale": total, change, count back, quick-change scam, return), `#/room/closing` ("Closing Time", five locks, a hint costs a star) and `#/room/whatifs` (five things go wrong,
    4 of 5 passes day 6). Made-up numbers; the clock only runs here, never on real work.
  - `#/weekcard/<id>`: results card, plus a 1080×1080 picture. Shows the name only after they say yes.
  - `#/weekcert/<id>`: certificate, once the solo day passes.
- Data: everything sits on the plan in the shared `ramp` area as `p.wk` = {asks, pass, rooms, helped, lim, share,
  guest, solo}. No new tables. Drawer counts come from the till (manager-only), so staff phones say "your manager sees this".
- Scorecard rows: jobs done, daily checks, drawer counts within the allowance, customer orders right, times the
  owner was needed (first 3 free), lesson checks, practice rooms, customers helped (not graded). Grade A/B/C or
  "Still learning"; no ranking against other people (council check: leaderboards backfire).
- Guest challengers: a checkbox when the week starts, plus notes on the page: practice first in the demo store,
  a guest who does real work is likely an employee owed wages (ask a lawyer), what guests never touch, consent and
  recording rules, tell the insurer.
- Plan and council verdict: https://claude.ai/artifact/Ha1ykrNEjSeWvXx1qqRps9
- Test: `tests/runweek-test.js`.
