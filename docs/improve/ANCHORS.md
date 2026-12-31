# The anchor panel (roadmap step 0: fair measuring)

Every wave used new bots, and the mix of bots alone moved a wave's average by up to 0.7. The anchor panel fixes that:
the same 12 made-up people, with the same goals, at every checkpoint wave. Their goals are in
`tests/playtest/personas.js` as `a01` to `a12` (ports 48201 to 48212, databases `pt_a01` to `pt_a12`).

**Frozen.** Never change an anchor's goals, device or store. To test something new, add a new id. If the owner drops a
shop kind (see the roadmap's "only Christian can decide"), retire that anchor and say so in the next wave's notes.

## The 12

| Id | Who | Role and store | Device | Taken from |
|---|---|---|---|---|
| a01 | Dana, craft and yarn shop, Ohio | owner, empty store | phone | zv339 |
| a02 | Earl, hardware store, types last year, loan | owner, empty store | laptop | zv340 |
| a03 | Bea, hair salon with products, Minnesota | owner, empty store | tablet | zv342 |
| a04 | Luis, taco and coffee counter, Texas | owner, empty store | phone | zv334 |
| a05 | Joan, evening money check | owner, running store | laptop | zv341 |
| a06 | Marta, one whole working day | owner, running store | tablet | zv325 |
| a07 | Glen, payroll and closing a month | owner, running store | laptop | new |
| a08 | Rosa, runs the store alone for a day | manager | tablet | zv332 |
| a09 | Max, schedule, fixes and time-off answers | manager | phone | new |
| a10 | Kayla, closing clerk, store tablet PIN | staff | tablet | zv336 |
| a11 | Sam, new clerk, store tablet PIN | staff | tablet | zv338 |
| a12 | Kayla, 16, on her own phone | staff | phone | teen |

Devices: 4 phones, 3 laptops, 5 tablets (staff mostly work on the store tablet).
The running store (seed `lived`) has last year and this year of sales, bills, stock and pay (`tests/playtest/books-seed.js`).

## Run it

```bash
KEEP_DB=1 bash tests/playtest/run.sh a01 a02 a03 a04 a05 a06 a07 a08 a09 a10 a11 a12
```

Give each bot the usual agent prompt (`tests/playtest/PLAYBOOK.md`). The first time, run the same build twice and
write down how much each bot's score moved: that is the noise. A change smaller than the noise is not a change.

## How to score

1. **Each bot:** the five scores (intuitive, teaches by doing, feels good, never a dead end, trustworthy with my data),
   their average, and the change from that bot's last run. Compare a bot only with itself.
2. **Panel average, fixed weights:** new owners 30%, running-store owners 30%, managers 15%, staff 25%. Inside a group
   every bot counts the same. Keep these weights; changing them breaks the comparison.
3. **Experts apart.** Expert bots (tax preparer, IT, payroll, and so on) are never in the panel average. Report them in
   their own table.
4. **Tag every finding:** `app` (the app is wrong), `harness` (the test setup or the driver), or `scope` (a feature
   the owner has not decided on, like chair rent for salons). Only `app` findings go to fixers.
5. **"Maybe driver" findings** (a tap that did nothing, a missing confirm, a dropped table) count only after someone
   reproduces them by hand or in a test.
6. **What "8" means** (from the roadmap): panel 8 or more, no bot and no measure under 7, owners at 7.5 or more, no
   lost data and no wrong money or legal figure, two waves in a row.

`node tests/playtest/score.js <reports folder> [last wave's folder]` puts the scores into one table.
