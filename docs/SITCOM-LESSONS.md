# Sitcom stills: teaching lessons through comic scenes

Major lessons and guides get 1 to 3 comic stills placed between their sections, staged like an '80s/'90s TV sitcom
with the app's cast. Each still teaches one thing the reader is about to do and ends with "What this means for you",
linking to the real step. Sample: the Insurance lesson (`#/lesson/insurance`), episode "The Drip".

Code: `app/sitcom-data.js` (scenes, field reference at the top), `app/sitcom.js` (drawing), hooked into
`app/basics.js` at four spots: `now` (after "Why it matters"), `short` (after the 30-second version), `steps`
(after "Do this"), `end` (before "Go deeper"). Test: `node tests/sitcom-test.js [screenshot folder]`.

## How each character plays (Christian, Dec 3 2026)

| Character | Plays | In a lesson |
|---|---|---|
| Walt | the lovable lead owner, nosy, big heart, behind on paperwork | makes the mistake the reader would make; mug in every scene |
| Sam | the oafish new kid with a huge heart who sometimes can't pull it off | stumbles relatably; over the series he grows into the best of them, the next entrepreneur |
| June | the tech one: gets people to actually use the app | teases and pushes everyone (staff, owner, customers) toward the right button |
| Margot | the warm, commanding sitcom mom: runs the room, firm and fond | explains the by-the-book version; never flustered for long |
| Roscoe | fast-talking lawyer, a rule breaker at heart trying to teach you the rules | Goofus and Gallant: what you gain or lose by cutting corners vs. following the law to a T, from your own point of view, and why the book wins. Both sides honest; never a how-to for the shortcut |
| Augustus | a respectable '90s sitcom dad who sits you down, with deadpan on top | long shaggy-dog setup, dry anti-climax, then one sincere line |

Will-they-won't-they (Margot and Roscoe) stays PG: banter and near-misses only. All jokes are original; borrow a
comedian's rhythm, never their material. Everything stays workplace-appropriate, since staff and customers see it.

## Adding a scene

1. Write the scene in `SCENES` (key `lesson:<id>`, `guide:<id>`, ...): where it goes, title, balloons, after-lines,
   laugh sign, takeaway, and the step it sets up. Keep balloons short; long setups go in a caption or after-lines.
2. Add its picture to `images` in `app/art/guides/prompts.json` as `sitcom-<topic>-<n>`. The scene line names each
   face's feeling, says "staged like a 1980s TV sitcom shot... room at the top for speech balloons", and has no words.
3. Make it with the art bible pipeline (`docs/ART-BIBLE.md`): fresh ChatGPT chat, lineup attached, QA list
   (count hands, June's bun, Walt's hair, height order). Save 720x480 `.webp` to `app/art/guides/` and list the id
   in `ART` in `sitcom-data.js`. Until then the scene shows as a script card.

## Episode setups (Christian, Dec 3 2026)

Every lesson is one short episode built on a comedic setup from the highest-rated sitcom episodes of the classic
peak seasons: the bet, the surprise inspection, the secret everybody already knows, the bottle episode, the
get-rich-quick scheme, the whodunit, the blackout, racing to stop it, the intervention, the new kid's first day, and
so on. Only the shape is borrowed; every story, joke and line is original. The setup shows on the first slate
("A classic: The bet"). The slow-burn Margot and Roscoe will-they-won't-they runs lightly in the background across
lessons (a near-moment, an interruption, a step apart), never the main joke of a lesson, and always PG.

The other lessons live in `app/sitcom-episodes.js` (same fields as `sitcom-data.js`). Their art prompts are in
`app/art/guides/prompts.json` (ids `sitcom-<lesson>-<n>`); until a picture is drawn and listed in `ART`, the scene
shows as a script card ("Picture on the way. Here's the script.").
