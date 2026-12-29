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
| Veronica | the warm, commanding sitcom mom: runs the room, firm and fond | explains the by-the-book version; never flustered for long |
| Roscoe | fast-talking lawyer, a rule breaker at heart trying to teach you the rules | Goofus and Gallant: what you gain or lose by cutting corners vs. following the law to a T, from your own point of view, and why the book wins. Both sides honest; never a how-to for the shortcut |
| Augustus | a respectable '90s sitcom dad who sits you down, with deadpan on top | long shaggy-dog setup, dry anti-climax, then one sincere line |

Will-they-won't-they (Veronica and Roscoe) stays PG: banter and near-misses only. All jokes are original; borrow a
comedian's rhythm, never their material. Everything stays workplace-appropriate, since staff and customers see it.

## Big Five profiles (approved by Christian, Dec 4 2026)

Scores run 0 to 100: O openness, C conscientiousness, E extraversion, A agreeableness, N neuroticism (how easily stressed). They keep each person's choices, lines and body language the same from lesson to lesson. Sam's scores move on purpose, because the story is his growth.

**Rule (Christian, Dec 4 2026): their flaws are what the app solves.** Every character has one main flaw that comes from their scores. Lessons show that flaw causing trouble and then the app easing it, so the reader sees their own weak spot and the fix.

No one is an ideal workhorse (Christian): an ideal worker wouldn't need the app. Every character, the mentors included, has a real clash between their personality and their role.

**Theme (Christian, Dec 4 2026): wisdom, when it's followed, overcomes many character flaws.** In the old days that wisdom lived in mentors and long-time managers. The app carries it back into the store at the moment it's needed, so a flaw gets answered by the right piece of wisdom, delivered by a feature. Every lesson runs the same beat: the flaw causes trouble, a mentor's wisdom names the fix, and the app makes that wisdom easy to follow.

| Who (role) | O | C | E | A | N | Clash with the role | The wisdom that answers it | How the app delivers it |
|---|---|---|---|---|---|---|---|---|
| Walt (owner) | 55 | 35 | 75 | 85 | 65 | Owning means planning and facing the money; he's disorganized and dodges numbers until they scare him. | "Look at the numbers every day and they never get scary." (Veronica) | Daily checklists, Do this next, live money view, cash forecast, ripple sliders that show hidden costs first. |
| Sam (new hire, future owner) | 70 | 30 → 75 | 50 | 90 | 70 → 35 | The job needs steady, careful work; he's scattered, nervous and afraid to ask. | "Nobody knows it all on day one. Ask, then do it the same way every time." (Augustus) | New mode step-by-step guides, the "?" on every screen, skill levels, shift note. He graduates to Expert mode. |
| June (front desk, app champion) | 85 | 55 | 80 | 55 | 25 | Teaching tech takes patience and follow-through; she races ahead, starts five things, and gets snippy when people lag. | "Meet people where they are, and finish one thing before the next." (Veronica) | Super-simple literal-steps version, New/Expert modes, "explain this", quick-start progress that keeps a setup going until it's done. |
| Veronica (MBA mentor) | 40 | 95 | 70 | 50 | 20 | She advises scrappy small shops, but she's rigid and blunt and wants the textbook way every time. | "The best plan is the one a small shop will actually follow." (Augustus) | Owner-stories flags where MBA advice and small-owner reality differ; the Light/Standard/Full formality dial. |
| Augustus (old entrepreneur) | 75 | 45 | 35 | 80 | 10 | A mentor has to pass things on; he never writes anything down and keeps it all in his head and his relationships. | "What you know is only worth what you hand down." (Walt learns to ask him) | Hand-over plan, "what only the old manager knew", vendor and regular notes, the why behind each task. |
| Roscoe (lawyer) | 85 | 40 | 90 | 50 | 60 | He teaches the rules but is a rule breaker at heart (the Goofus and Gallant engine). | "Every rule exists because somebody got burned. Let it be them, not you." (Roscoe, to himself) | Legal check, the fixed labor-law poster board, hiring-you-can-trust steps, risk sliders that show what a shortcut really costs. |

**Why these scores (research, checked Dec 4 2026).** Each clash is the gap between the person and what the research says their role rewards.
- *Owners:* entrepreneurs score higher than managers on conscientiousness and openness and lower on neuroticism and agreeableness (Zhao & Seibert 2006, meta-analysis, J. Applied Psychology 91:259; same pattern in UK panel data, Kang, Guzman & Malvaso 2023, Frontiers in Psychology 14:976022). Walt is the reverse on all four (low C, high N, very high A), so he avoids planning, money and hard calls. The app supplies the missing structure.
- *Any job:* conscientiousness is the steadiest predictor of performance, and emotional stability helps (synthesis of 54 meta-analyses, conscientiousness rho about .19 overall and .20 for jobs, neuroticism about -.15 for jobs; Wilmot & Ones, J. Personality 2022). Sam starts low C and high N, the profile that struggles most, and the guides carry him until his own habits form.
- *Retail service:* better service providers are higher in extraversion and agreeableness (Hurley 1998, J. Academy of Marketing Science 26:115). June is extraverted but only middling in agreeableness and follow-through, so she pushes people too hard. Sam is warm but quiet with customers.
- *Leaders and mentors:* extraversion is the strongest Big Five correlate of leadership, followed by conscientiousness, emotional stability and openness; agreeableness barely matters (Judge, Bono, Ilies & Gerhardt 2002, J. Applied Psychology 87:765). Veronica is low in openness, so she is rigid. Augustus is low in extraversion and conscientiousness, so he doesn't broadcast or document what he knows.
- *Rule breaking:* low conscientiousness and low agreeableness go with workplace deviance (Berry, Ones & Sackett 2007, J. Applied Psychology 92:410). Roscoe's 40 C and 50 A put him right where the temptation lives, and that is his inner conflict.

Worldviews: Walt, a handshake should be enough and the store is family. Sam, wants to do right by everyone and fears he isn't enough yet. June, good tools make work feel lighter and people use what's fun. Veronica, process and numbers protect people. Augustus, relationships are the real balance sheet. Roscoe, every rule exists because someone got burned, and he knows the shortcuts too well.

Body language follows from the scores (see `docs/ART-BIBLE.md`, "Body language matches the feeling"): high N shows as self-soothing and shoulders up under stress; high E as big gestures and close distance; high C as stillness and order; high A as fronting, nods and head tilts.

## Adding a scene

1. Write the scene in `SCENES` (key `lesson:<id>`, `guide:<id>`, ...): where it goes, title, balloons, after-lines,
   takeaway, and the step it sets up. Keep balloons short; long setups go in a caption or after-lines.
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
("A classic: The bet"). The slow-burn Veronica and Roscoe will-they-won't-they runs lightly in the background across
lessons (a near-moment, an interruption, a step apart), never the main joke of a lesson, and always PG.

The other lessons live in `app/sitcom-episodes.js` (same fields as `sitcom-data.js`). Their art prompts are in
`app/art/guides/prompts.json` (ids `sitcom-<lesson>-<n>`); until a picture is drawn and listed in `ART`, the scene
shows as a script card ("Picture on the way. Here's the script.").

## What makes people care about the cast (Christian, Dec 3 2026)

Christian asked for the cast to feel more human, so people get invested in their stories and lives. The ideas below
come from research on what makes people attach to someone (only the PG, non-romantic-mechanics parts, applied openly).
Everything stays fit for required staff training: nothing suggestive, nothing coded in the art.

1. **Layers.** People attach to characters with complexity. Each character has a contradiction the reader slowly learns:
   Roscoe the rule breaker teaching the rules; Veronica, who runs every room and secretly enjoys being surprised; Walt, big
   and loud and too proud to ask for help; Augustus, deadpan, who lets one sincere line slip per scene; June, the tease
   who is always the first to champion someone; Sam, who fumbles and keeps showing up.
2. **Time.** The more often people spend time with someone, the more they care. Threads run across lessons and pay off:
   Sam's growth (asks for homework in Hiring, writes down the clerk's name in Licenses, books Walt's help session in
   Help), Walt's pride softening, Roscoe slowly becoming the guy who reads every page.
3. **Support when someone is low.** The strongest bond comes from being helped in a vulnerable moment. Give most
   episodes one: Sam lays a blanket over a worn-out Walt; "Walt. You ARE the store."; Veronica backing Sam after a fumble.
4. **Wanting to impress someone.** Love shows up as trying to impress, protect and brag. Sam wants to impress Walt and
   Augustus; Walt brags about Sam to customers; Roscoe tries to impress Veronica by doing things by the book, which is
   his inner conflict and the slow burn in one beat.
5. **The team.** People love a group with its own identity that wins and loses together. The shop crew is a team:
   applause beats for shared wins, and the friendly rivalry with the big-box store out by the highway.
6. **Eyes.** People read eye contact as connection. In the art, characters look at each other (never at the viewer
   unless it's a deliberate fourth-wall lesson).

**The relationships and their classic shapes:** Walt and Sam, the mentor who sees himself in the new kid; Walt and
Augustus, the father figure with stories; June and Sam, sibling-style teasing with fierce loyalty; June and Walt, the
young one managing up; Veronica and Roscoe, opposites with banter and a slow burn that never lands in a lesson (near
moments get interrupted, they step apart, PG always); the whole crew, the workplace family.

## Each still is a standalone gag (Christian, Dec 3 2026)

For now a scene frames the lesson at hand: it sets the mood and lands a chuckle right before the tutorial. It does not
carry the walkthrough (a fuller comic walkthrough may come later). Rules, checked by tests/sitcom-test.js: 2 or 3
balloons, setup then punchline, punchline last; each balloon 80 characters or fewer; nothing trails off ("..."); no
script lines under the picture. Balloons stack top to bottom in speaking order, each leaning toward its speaker.

## Every line is a hook (Christian, Dec 3 2026)

The dialogue's job is to make the reader curious about this lesson. Every line must be relevant to the topic: a
question the reader is already half asking, the stakes in plain dollars, or a surprising fact. Keep it light and in
character, but no joke for its own sake. End on the thing the lesson below answers.
