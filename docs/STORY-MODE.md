# Story mode: running the real store is the game

Christian (Dec 20 2026): in the opt-in game look, everything the owner sets up and fills in should matter to the game and change what the characters say. The AI council (ChatGPT, Gemini and Claude, 4 rounds) said it's doable as a **thin story layer**. Run notes are in the project files at `ai-council/run-2026-12-20-game-mode/verdict.md`.

## How it works
- **Facts** (`app/story.js`, `FACTS`): small pure functions over the store's real records. A fact that can't be known yet is `null` (unknown), never false or zero. A scene that needs an unknown fact waits.
  - `setup.done`: Quick start finished, or "I'm already set up".
  - `checklist.open_done_days`: mornings in the last 14 days with every opening step ticked. This is a count, not a streak, so missing a day takes nothing away.
  - `orders.paid_count`: paid customer special orders, from Customers and from Order a book.
- **Scenes** (`app/story-data.js`): plain data. Each one has a `when` (a fact), its cast, 4 to 8 lines and 2 or 3 choices. Choices only open a real screen (`go`), and nothing is changed from a scene.
- **Engine** (`pick`):
  - Owner only, and never on a shared counter device.
  - At most one scene a day on its own, plus scenes about something just done, up to 3 a day.
  - The first time the look is turned on in a store with history: **one** catch-up scene, with the rest filed as caught up.
- **Log** (`S.story.log`, kept on this device): records what was shown, chosen, dismissed or caught up. The chapter comes from the log.
- **Switch**: Look menu → Plain / Game / **Game, story off**.

## Chapter 1: Finding Your Feet (owner only)
| Scene | Plays when | Cast | Leads to |
|---|---|---|---|
| Open for Business | setup done | Walt, June | Checklists |
| Before the Bell | first full opening checklist | Walt, Sam | Checklists |
| A Book We Don't Have | first paid special order | Sam, Walt, Augustus | the screen holding that order |
| Getting the Hang of It | 3 full openings in 14 days | Sam, Margot | Checklists |
| Finding Your Feet | the four above seen | Walt, Sam | How business works |

The special-order scene is the council's blind-audition winner (3 of 3 votes). Christian is the final editor of every line.

## Guardrails (checked by `tests/story-test.js`)
- No ranking, no penalties, no streaks, and no "failed / behind / should have".
- No placeholder except `{store}`, so no customer or staff names ever appear.
- Every scene has "Not now", and every choice opens a screen that exists.
- Not in v1: book jar, slow-week, bill-due and staff scenes. These are the ones most likely to feel like judgment; they wait for the 3-week test.

## The 3-week test (in the store)
1. **Week 1:** use the plain look, as normal.
2. **Week 2:** turn on Game with the story.
3. **Week 3:** no reminders to use it.

**Pass if all of these hold:**
- No wrong or repeated scenes.
- At least 3 scenes led to a real action.
- Nothing got slower, and nothing felt like pressure.
- You keep it on.

## Not yet
- The log stays on one device; it is not shared.
- There's no "story so far" screen.
- New art is limited to the cast's existing emotes. A "paid, not ordered" badge and a paid → ordered → called strip are next if the test passes.

![Special-order scene on a computer](game-look/story-special-order-pc.jpg)
![Open for Business on a phone](game-look/story-open-for-business-phone.jpg)
