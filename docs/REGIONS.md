# Regions: the same tutorials, tuned to the people of a place

Started Dec 4 2026 (Christian: "Can we do that within these tutorials as Midwest?"). Regional campaigns sell one region at a time, so every tutorial can carry a regional layer on top of the plain version.

## How it works
- `app/region-data.js` holds the regions. A region can replace any field of a basics lesson (`now`, `tip`, `short`, `steps`, `roles`, ...), add paragraphs to a deep-dive section by its title (`addP`), replace a learn entry's `exec`/`simple`, and replace the balloons and takeaway of any sitcom scene.
- Anything a region leaves out shows the plain version. Switching back needs no reload.
- Choosing a region: `?region=neutral|midwest` in the address, else the saved choice (`localStorage ss_region`), else Midwest. A tuned lesson shows "Tuned for Antigo and rural Wisconsin · Show the plain version" under its title.
- Check: `node tools/scene-lint.js --region` (also runs in `--before`). Rules live in `app/art/sets/scene-rules.json` under `region`.

## Writing rules for any region
1. Everything local comes from research or from a local person. Each region lists its sources (`src`).
2. Present-day sayings, slang and jokes go in `phrases` with `ok:false` until a local confirms them. The app never shows an unconfirmed phrase.
3. Period lines from old newspapers go in `history` with the paper, date and page. Leave out crimes, injuries and deaths.
4. Dollar cost and time cost in the first two sentences, then the benefit. No hype words. Never promise a sales lift.
5. Humor is gentle, situational and deadpan, aimed at the situation or the software, never the town, its faiths or rural life.
6. Warmth shows in actions. The moral is shown, never stated.
7. Hard things are weather, not villains: each struggle sits beside a real local strength. No numbers about local poverty, health or crime.
8. No therapy-speak, no diagnoses, no current politics, no business cast as a villain.
9. No invented church, fish-fry or supper-club names. No real townspeople without fresh written consent.

## Midwest: Antigo and rural Wisconsin
Sources: the Antigo character bible (JRPG export, Dec 4 2026); `comic-sets/midwest-culture-distill.md` (24 rules distilled from six research reports); the knowledge pack's Fifth Avenue history (Antigo Daily Journal, Weekly News Item, Antigo Republican, Dessureau 1922).

What the research supports:
- A mixed continental town (German about half; Irish, Polish, English and Czech), parish- and lodge-centred, co-ops and credit unions as normal good sense, wary of debt and of decisions made far away.
- Calendar: March and April are the weakest months; mid-November to mid-December is the best downtown window; the gun deer opener weekend is also Downtown Widows Weekend; winter means frozen pipes, ice dams and icy steps; the seed potato dig runs mid-September to October.
- The town's 1885 civic creed: "Talk about it. Don't be a knocker. Be courteous to strangers. Beautify the streets."
- The papers' own deadpan: "Our annual fire was a little late" (Antigo Republican, Jan 5 1893); "Fire That at First Seems a Joke." (Daily Journal, Dec 14 1910); "Tornado plainly visible from the city" (Daily Journal, June 16 1922).
- Real lessons in the record: Strasser's stock, $40,000 insured for $28,500 (Weekly News Item, Dec 12 1891), and the city records that burned because "the city did not own a safe" (same issue).

What it does not support: the "Virginian" values are Christian's design choice, not local history; the Puritan thread is institutions and money only; "Prussian" means Poles from Prussian provinces. No source studied present-day local humor or speech beyond regional dialect ("come with", "bring it with", "How goes it?", all waiting for Christian).

Done so far: Insurance (lesson, executive summary, coinsurance deep dive). Next: the other lessons and their sitcom balloons, once Christian has seen the Insurance before-and-after (`/mnt/project-files/regions/insurance-before-after.png`).
