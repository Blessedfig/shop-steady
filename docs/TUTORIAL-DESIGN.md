# How Downtown Stube teaches: lessons from game tutorials

The goal: someone walks into a store whose manager just quit (or opens their first store, or starts their first shift)
and is running it well within days. The app teaches the way the best video games do: by doing the real thing,
one new thing at a time, with help right where it's needed. Code: `app/takeover.js` (the hand-over, "How this store runs")
and `app/ramp.js` (first-days plans, "Do this next", tips, New / Expert).

## What good tutorials do, and what we took from each

| Game | What it does well | In the app |
|---|---|---|
| **Super Mario Bros. 1-1** | The level teaches without text: the first enemy and the first mushroom are placed so you learn by playing. | Plan steps send you to the real screen (do an actual opening checklist, build an actual order). Nothing is a quiz about a screen you haven't used. |
| **Portal** | One idea per test chamber, in a safe room, and then ideas get combined. | Each plan day has 3 to 5 short jobs on one theme (bearings, stock, customers, money, run it). The last day combines them: "run a whole day from Today". |
| **Zelda: Breath of the Wild** | The Great Plateau: a small fenced area teaches the essentials before the world opens. | "Your tools so far": while someone is on their plan, Today shows only the tools their plan has reached. New ones get a "New" tag as days open up. The whole app is one tap away ("Show the whole app"). Nothing is locked. |
| **Stardew Valley / Animal Crossing** | One gentle quest at a time from a guide character; each day ends with a summary; a daily rhythm. | One "Do this next" card at the top, from June (the guide). An end-of-day recap ("Day 1 done: you can now…, next up…"). The store's weekly rhythm (order day, deposit day) shows on its day. |
| **Hades** | New systems are introduced across runs, only when they matter; returning players aren't slowed down. | The lessons on insurance, loans, sales tax and hiring arrive as single steps right when they matter (sales tax next to the seller's permit, workers' comp next to the first hire), not as a course up front. |
| **Animal Crossing / Persona (talking to characters)** | Help comes from someone you talk to, in short bubbles, when you ask. | June: Today opens as a text conversation with tap-to-reply prompts; "Ask June" on every screen. Veronica, Augustus and Roscoe chime in on their topics with their own bubbles. |
| **Celeste** | Assist Mode: you choose how much help, it never shames you, and you can change it any time. | New / Expert ("Show me around" / "I know my way"), asked once with one tap, switchable in the top menu and on each plan. Plans never lock days: "You're on day 2's list. No rush." |

## What bad tutorials do, and what we avoid

| Bad pattern | Where people know it from | What we do instead |
|---|---|---|
| A wall of text before you can play | Many RPG and strategy games' opening screens | No intro screens. The hand-over's first screen is three choices and a name. Each step shows one sentence of "why". |
| Forced, unskippable hand-holding | Long scripted openings that won't let you leave | Every hand-over step has "Skip for now"; every plan step has "I did this"; tips have "Got it"; experts get none of it. |
| Everything at once | Mobile games that pop up five menus with arrows on day one | One card says what's next. The rest of "Needs you" folds away on the first days. The Front desk home holds later-day buttons under "More" until their day. |
| Teaching before it's needed | Tutorials that cover a system you won't touch for hours | Tips appear the first time you open a screen, not before. Lessons sit in the plan at the step they belong to. |
| Help you can't find again | Tutorials that play once and are gone | The "?" next to every screen title explains that screen any time, with the step-by-step guide or lesson that fits, in both modes. "How this store runs" is always one tap from Today and the Front desk. |

## The rules we hold every new screen to

1. **One thing at a time.** A screen leads with the one action that matters; everything else is a tap away.
2. **Teach by doing.** A plan step points at the real screen, and ticks itself off when the app sees it done.
3. **Just in time.** A tip shows the first time a screen opens (guided mode), never before.
4. **Never locked, never forced.** Skip, "I did this", "Show the whole app" and Expert are always there.
5. **Always findable.** The "?" on every title, and "How this store runs" for the store's own ways.
6. **Celebrate progress.** A ring on the plan, a recap at the end of each day, "New" on tools that just opened.

To add a tip for a new screen: put a line in `HELP` in `app/ramp.js`, or call `A.addScreenTips({viewId: 'one line'})`
(or `{t, href, label}` to link a guide or lesson) from your module.
