# Bot playtest playbook

Five made-up people use the real app, signed in against a local test database, the way real users would. Each bot
only sees what is on screen and taps what it sees. It never reads the app's code and never types addresses.
It writes down every place it gets stuck, confused, hits a dead end, loses an entry, or feels bad.

## Run it

For checkpoint waves, run the frozen anchor panel (`a01` to `a12`): see `docs/improve/ANCHORS.md`.

```bash
npm i pg --prefix /tmp/pgmod            # once
export PG_MODULE=/tmp/pgmod/node_modules/pg
bash tests/playtest/run.sh               # fresh DB, one copy per persona, seeded, drivers started (ports 47801-47805)
node tests/playtest/pt.js teen look      # what Kayla sees now
```

Then give each persona to an agent with the prompt below (replace `<id>`). They can run at the same time.
After all finish: `node tests/playtest/report.js` merges `out/*/notes.jsonl` + `out/*/report.md` into `out/SUMMARY.md`.
Stop drivers: `node tests/playtest/pt.js <id> quit`.

The personas, their devices and their week of goals are in `personas.js`. The goals say what the person wants,
never where it is in the app. Add a persona there to test a new kind of user.

## Agent prompt

> You are playtesting a small-business app as **<who from personas.js>**. You are that person: their patience, their
> vocabulary, their device. Your week of goals is below. Use ONLY the command line tool in /home/claude/shop-steady:
> `node tests/playtest/pt.js <id> <command>`. Commands: `look` (visible screen), `lookall` (whole page), `tap N` or
> `tap "words"`, `type N text`, `choose N option`, `check N`, `upload N` (attaches a receipt photo), `key Enter`,
> `scroll` / `scroll up`, `top`, `back`, `wait 3`, `reload` (close and reopen the app), `newdevice` (sign in on another
> device: use it to check that what you entered really saved), `shot name`, and
> `note <kind> <what happened>` where kind is stuck, confused, deadend, nosave, feelsbad, bug or good.
> Do not read the app's source code, tests or docs; play blind like a real user. Do not guess hidden addresses.
> For each goal: try to do it the way your person would. If your person would give up, note `stuck` and say what they
> would have needed, then move on (you may then search harder as a tester, and note how it was finally found).
> After entering anything important, check it stuck (`reload`, and sometimes `newdevice`). Note jargon your person
> wouldn't know, walls of text they wouldn't read, buttons that do nothing, pop-ups, errors, anything that feels
> scolding, cold or stressful, and things that felt good. Judge against: intuitive, teaches by doing, feels good,
> never a dead end. Budget about 150 commands. Finish by writing `tests/playtest/out/<id>/report.md`: one line per
> goal (done / done with trouble / gave up, and command count), then findings ranked worst first, each with what
> happened, why it matters for this person, a suggested fix, and the picture path from the note. End with a **verdict**
> in your person's voice: scores 1-10 for intuitive, teaches by doing, feels good, never a dead end, and
> trustworthy with my data; "Would I still be using this after week 2?" yes/no and the one reason; and the one change
> that would most change your mind. (If file writing is refused, return the full report as your final message.)

## Judge

After every persona has reported, one more agent reads all `out/*/report.md` (not the app) and writes
`out/SUMMARY.md`: duplicates merged, each finding scored by harm (lost work or money > dead end > confusion > polish)
x how many kinds of people hit it, ranked, with the verdict table, and split into clear bugs vs. design picks for the owner.

## Round 2 personas (Dec 9)

`cafe`, `cleaning`, `maker` (other business and user types) and `stress` + `stress2` (severe use: one agent drives
both, the manager's tablet and Kayla's phone in the same store at once). Add them to a running database with
`KEEP_DB=1 bash tests/playtest/run.sh cafe cleaning maker stress stress2`.

## Tips the bots learned (Dec 9)

- Tap by number; numbers follow the last `look` (visible part only) and change after scrolling or a `note`.
- Browser pop-ups (confirm/prompt) are answered "OK"/empty by the driver, so a finding about a missing confirm may
  be the driver: check the app asked first.
- The driver's screen reader sometimes drops tables or link words inside sentences; check the picture before
  reporting missing text.
- Shared test logins (Max Ruiz, Kayla Berg, *@test.local) come from `db.sh`, not the app. The owner login is named as
  the persona when the persona is the owner, else "Store Owner" (`personas.js` ownerName).
- The lived store (seed 'lived') has all of last year and this year up to yesterday: typed sales, bills, stock bought,
  payroll, and time-clock punches this month (`books-seed.js`). The state is Wisconsin at 5.5%.
- `KEEP_DB=1` builds a fresh base (`pt_base`) from this repo's database files on the running server, so new personas
  never miss a newer database file. A database copied before Dec 26 may lack safekeep.sql and takeout.sql.

## Regression checks for what the Dec 9 playtest found

`PGDATABASE=pt_fix node tests/playtest/fixes-test.js` (a database seeded 'lived', e.g. `KEEP_DB=1 bash tests/playtest/run.sh`
then copy one) checks: checklist credit, double-tap clock in, hours headline, expense $0 / huge amount / Remove + Undo,
store-mode lock, plain outside-service message, book lookup down -> saved request, receiving Received + Damaged in a row.

## "What do I do right now?" personas (Dec 9)

`rn_shift`, `rn_owner`, `rn_counter`, `rn_new`: one moment each (starting a shift at 9:55, the owner at 8:10, the counter
mid-shift with a customer waiting, a brand-new store's first open), each with one goal, measured in taps to the right
first action. `clock:'HH:MM'` in personas.js starts the app's clock at that time today. Results and before/after
pictures: /mnt/project-files/opening-screen/right-now-playtest-results.md.
