# Downtown Stube art bible

The MBA mentor is **Veronica Vance** (Christian, Dec 28; she was "Margot"). Only the name changed. Her id, file names and the drawing prompts in `prompts.json` still say `margot`, so the approved art stays matched; anything a reader sees says Veronica.

The guides, lessons and story use one cast in one style. These rules make picture number 1,000 look like it came from the same illustrator as picture number 1.

## The kit

| Piece | Where | Rule |
|---|---|---|
| Locked style block | `style` in `app/art/guides/prompts.json` | Never retype, shorten or "improve" it inside a prompt. Change it only in the file, on purpose, with Christian's OK. |
| Character sheets | `cast` in the same file | One exact sheet each for Walt, Sam, June, Veronica, Augustus, Roscoe: face, eyes, hair, body, outfit, colors, prop. |
| Settings | `settings` | Shop, Veronica's high-rise office, Augustus's den, Roscoe's strip-mall office, plain lineup backdrop. |
| Master reference | `app/art/guides/ref-lineup.png` | The approved six-character lineup. Attach it to every prompt. |
| Template | `node tools/art-prompt.js <id>` | Builds the whole message. Only the scene line differs between pictures. |

## Proportion sheet

Measured from the approved lineup (see `app/art/guides/height-chart.png`). The same text is part of every character's sheet in `prompts.json`, so it goes out with every prompt.

| Character | Height | Heads tall | Build | Eyes |
|---|---|---|---|---|
| Sam | 6'2", tallest | 6 | slim, shoulders 1.4 heads wide, legs 52% | slightly large, green, halfway down |
| Augustus | 6'0" stooped (6'3" straight), head at Sam's brows | 6.5 | bony, shoulders 1.3 heads, legs 50% | smallish, pale blue, deep-set under heavy brows |
| Veronica | 6'0" in loafers | 6.5 | curvy hourglass, shoulders 1.5 heads, hips as wide as shoulders, legs 50%; always modest professional clothes and poses | medium almond, green, behind glasses |
| Roscoe | 5'8" | 5.5 | wiry, shoulders 1.4 heads, legs 50% | medium hazel, a bit above halfway, mobile brows |
| Walt | 5'3" (glasses to 5'4") | 4.5 | pear-shaped, belly wider than his 1.6-head shoulders, legs 40% | medium, light blue, close to his round nose |
| June | 5'1" (bun and bow to 5'4") | 5 | petite, shoulders 1.4 heads, legs 47% | the largest of the cast, dark brown, long lashes |

Order, shortest to tallest: June, Walt (heads about level), Roscoe, Veronica and stooped Augustus (about level), Sam. Image generators hold this order reliably but not exact inches, so the QA check is the order and the rough gaps, not a ruler.

## Making a picture

1. Add the picture to `images` in `prompts.json`: `id`, `size`, `setting`, `cast`, `where`, and a one or two sentence `prompt` (the scene line). Say what each face feels.
2. Run `node tools/art-prompt.js <id>`. It prints the message and names the file to attach.
3. Open a **brand-new ChatGPT chat**. Never reuse one; it drifts.
4. Attach `ref-lineup.png`, paste the message exactly, send.
5. Run the QA check below. If the picture is wrong overall, reject and regenerate in a new chat. If one spot is wrong (a hollow book, a loose bun, a third hand), fix just that spot (next section).
6. Save as `app/art/guides/<id>.webp` (720x480 landscape, 600x600 square) and add the id to `ART` in `app/guides-data.js`.

## Triple check before a picture is used (Christian, Dec 4 2026)

1. Count hands: every person has exactly two hands, five fingers each; whatever they hold (phone, pencil, mug,
   tablet) is in one of those two hands. A third hand on a notepad fails.
2. Character sheet: hair (June's HIGH PUFF BUN with the scarf bow, Walt's bald top, Sam's shaggy blond), outfit,
   props and heights match the lineup.
3. Hand direction (Christian, Dec 4: Roscoe's pointing hand was backwards): zoom in on EVERY hand, one at a time.
   Trace each hand back along its arm to its shoulder. Check that it is the right hand or left hand it should be,
   that the palm or back faces the way that arm allows, and that the thumb is on the correct side (on a right hand
   seen palm-out, the thumb is on the viewer's left). A hand that only "counts right" can still fail.
4. Depth and physics (Christian, Dec 4: Sam's legs in front of a counter he writes on): who is in front of what.
   Anyone writing on, leaning on or standing at a counter or desk is BEHIND it (legs hidden by its front) or clearly
   beside it, never with legs in front and hands on top. No body passing through furniture, no floating objects,
   feet on the floor, cords and straps that connect to something, nothing melting.
5. Objects and tools are built and used like the real thing (Christian, Dec 4: a scanner whose window and trigger
   faced opposite ways; coins pouring out of a piggy bank's snout; a briefcase hanging in midair). Compare each prop
   with a photo of the real object: a barcode scanner has its window on the front tip and the trigger under it on the
   same side; coins go through the slot; anything carried is held by a hand, hangs from a strap that is drawn, or
   rests on a surface. A hand holding a tool grips it the real way (scanner: palm around the back of the grip, index
   finger on the trigger). Clothing hangs on the right side of the body: a name tag on a lanyard hangs on the chest, so
   it is hidden when the person is seen from behind (Christian, Dec 4).
6. Expression fits the scene and the sheet (June's mouth mostly closed; Sam's tongue out only when the scene asks).
Look at the picture at full size, then crop each person and each hand. Fix one spot with the Comment tool; redraw
when hands or bodies are wrong.

## Warmth in the staging (sitcom stills)

Characters look at each other, with readable feelings: pride, worry, support, admiration. Show care through plain
actions (a hand on a shoulder, a blanket over a sleeping Walt, a thumbs up). Veronica and Roscoe: professional distance,
banter, at most a near moment that gets interrupted. Nothing suggestive, no flirt poses, nothing coded. If it would look
odd in a required staff training video, it fails QA.

## Fixing one spot without changing the rest

Don't re-prompt the whole picture to fix one thing: a new prompt redraws everything and the scene drifts. Use the image viewer's **Comment** tool (click a spot, type the fix). In our test (Dec 3, June's bun) it changed only 0.2% of the picture outside the fixed spot. The patch step below takes that to zero:

1. Open the picture in its own ChatGPT chat, click **Comment**, click the spot, and type the fix plus "keep everything else exactly the same". Send.
2. Save ChatGPT's result, then patch only the fixed area into the approved original:
   `python3 tools/art-patch.py original.png edited.png fixed.png --box x0,y0,x1,y1 --report diff.png`
   Everything outside the box stays pixel-for-pixel the original; the report shows (in red) and measures what ChatGPT changed elsewhere.
3. Run the QA list on the fixed picture, especially the seam around the box.

A change that moves a whole body (making someone shorter) cannot be patched cleanly; regenerate that picture in a new chat instead.

## Sets, cameras and storyboards (Christian, Dec 4 2026)

The world is a real, planned place with rules and consequences. Christian approved the furnished sets on Dec 4 2026, so they are **locked**: nothing about a set changes unless the continuity log (`docs/CONTINUITY.md`) records an in-story change. Anything that departs from the plan fails QA.

The plans and empty sets live in `_art/sets/`:
- `store-plan.png`: the store, Main Street at the top. Cameras **A** to the window (default), **B** to the nook, **C** at the counter, **D** the back room, **E** outside. The required labor-law posters board hangs in the center of the back-room back wall, beside the time clock and coat hooks, and never moves. So do the EXIT sign, extinguisher and first-aid kit. A narrow broom closet sits on the same back wall between the posters board and the metal shelving (added Dec 4 2026, see the continuity log).
- `den-plan.png`: Augustus's den with every prop fixed (fieldstone fireplace, walnut shelves with the ladder on the left, the brass-ring floor globe on its three-legged stand by the lake window, two oxblood wingbacks, round walnut table with decanter and two glasses, brass bar cart by the green hall door). Cameras **A** to the fire, **B** to the lake, **C** to the door. Augustus sits in wingback R by the globe.
- `places-plan.png`: Veronica's office and Roscoe's office, one camera each.
- `set-<place>-<camera>.webp`: the empty set picture for each camera. These are the look of record.

Every picture is shot like a multi-camera sitcom:
1. **Storyboard first.** Add the frame to `_art/sets/storyboards.json`: set, camera, and for each person where they stand on the plan, which way they face, what they hold and do (and `screen` for where they appear in frame). Run `python3 _art/sets/storyboard.py _art/sets/storyboards.json <out>`: it draws the blocking on the plan next to a thumbnail on the empty set.
2. **Attach the design to ChatGPT**, every time: the cast lineup, the empty set picture for that camera, and the storyboard frame, with the fixed set text. ChatGPT draws from the design; it never invents the room.
3. **QA adds three checks:** the set matches the empty set picture (walls, doors, windows, furniture, props in their places); the blocking matches the storyboard (who is where, facing, holding); nothing contradicts the continuity log.

Weather and season show only through windows. Time of day may change; furniture may not.

### Body language matches the feeling (Christian, Dec 4 2026)

Every person's body tells the same story as their face and their line. Each storyboard frame gives every person a `feel`: the emotion, then the body that shows it (posture, hands, which way the torso faces, where the eyes go, how close they stand). The cues follow Vanessa Van Edwards, *Cues: Master the Secret Language of Charismatic Communication* (Portfolio, 2022), chapters 1 and 3 to 6, summarized in our own words. Nothing from the book is copied into the app.

- **Charisma is warmth plus competence** (ch. 1). The mentors show both. Someone low on both reads as easy to overlook, which is where Sam starts.
- **Leader cues** (ch. 3): leaning toward what interests you, an open body with nothing held in front as a barrier, the torso and toes turned toward the person you care about, sensible distance, and eye contact that holds.
- **Warmth cues** (ch. 4): head tilt when listening, nods, a quick eyebrow raise of recognition, real smiles that crinkle the eyes, light friendly touch where it fits, and mirroring the other person's pose when in sync.
- **Power cues** (ch. 5): shoulders down and away from the ears, head up, feet a little apart, steepled fingers, explaining with the hands in view, palms up to invite and palms down to settle. **Point at things, not at people**: to call on someone, use an open palm.
- **Danger cues** (ch. 6): stepping or leaning away (distancing), self-soothing touches, arms or objects held across the body as a block, hands on the forehead with eyes down (shame), a one-sided smirk (contempt), and a pulled-down mouth (doubt).
- **Congruence** (ch. 6): words, face and body agree. A mismatch reads as false, so use one only when that is the joke.

Baselines:
- Augustus: high warmth and high competence. Slow and still, open palms, steady gaze, leans back only to set up a punchline.
- Veronica: competence first (upright, grounded, steeple), warmed by a head tilt and real smiles. She calls on people with an open palm, never a pointed finger or marker.
- Roscoe: too much at once. Over-leans and talks with both hands in view, which reads as honest. When he is uneasy about a rule he distances or self-soothes, and that shows his inner conflict.
- June: fronts whoever she teases. She teases with an eyebrow raise, a head tilt and a closed smile, not a one-sided smirk (that reads as contempt).
- Walt: big and open, all heart. His tell is self-soothing (rubbing his neck, gripping the mug) when money scares him.
- Sam: starts turtled, with shoulders high, hands hidden and eyes down. Lesson by lesson he gets more grounded and open until he stands like a leader. The art shows his arc.

## Scene guidelines and the scene lint (Christian, Dec 4 2026)

Goal: characters you actually feel for, in a believable small team running a brick-and-mortar shop. Each source below is
boiled down to scene guidelines, and every guideline that a machine can check is a lint rule. Run
`node tools/scene-lint.js` before drawing (storyboards, art prompts, scripts) and after (finished pictures). Rules and
their sources live in `_art/sets/scene-rules.json`, so a new rule is a data change, not a code change.
FAIL blocks drawing or shipping. WARN means look at it, and it may be fine when it is the joke (mark the frame `joke: true`).

| Source | Scene guidelines | Lint rule (before / after) |
|---|---|---|
| *Cues* (Van Edwards 2022), our summary above | Point at things, never at people; call on people with an open palm. Tease with an eyebrow raise and a closed smile, never a one-sided smirk. The body agrees with the face and the line. Characters look at each other. | `no-pointing`, `smirk`, `mixed-signal`, `gaze` (before); `feel`, `no_pointing`, `gaze` sign-off (after) |
| Big Five profiles and research (`docs/SITCOM-LESSONS.md`) | Each person behaves from their scores. Veronica (C 95) never improvises or gets flustered. Augustus (E 35, N 10) is slow, still and deadpan. June (A 55) pushes but never with contempt. Walt and Sam (A 85 and 90) are never cold or smug. High N shows as self-soothing under stress. | `in-character` (body words per character), `voice` (lines per character: Veronica never wings it, Augustus never exclaims, Roscoe never teaches the shortcut) |
| Cast direction (`app/sitcom-data.js` header) | Walt has his mug in every store scene. Roscoe is a warm rule breaker, never a villain. Nobody talks to the reader except a marked fourth-wall lesson. | `sheet` (Walt's mug), `in-character`, `gaze` |
| Flaw, wisdom, app (approved Dec 4) | Every episode runs one beat: a crew member's flaw causes the trouble, a mentor's wisdom (or the reason behind the rule) names the fix, and the takeaway names the app step that makes it easy. | `beat` (WARN until older episodes are rewritten; `--strict` fails it) |
| Gag and hook rules (Dec 3) | 2 or 3 balloons, punchline last, 80 characters or fewer, nothing trails off; every line pulls toward the lesson; each scene ends on a takeaway (`learn`) tied to the real step (the WHY rule). | `gag`, `why` |
| Locked sets and plans | Only furniture on the plan. No closet, hallway, cash register, sofa or stairs in the store; no counter or desk in the den. "Behind the counter" and "customer side" must match the plan. Everyone in the storyboard stands where the camera can see them, and the thumbnail keeps the plan's left-to-right order. | `set-props`, `plan`, `camera`, `placement` |
| Continuity log (`docs/CONTINUITY.md`) | A change stays changed (the sold reading lamp never returns to the display table). Whoever speaks in a scene is in its picture. | `continuity` |
| Art QA (this file) | Two hands each; props built like the real thing; no words in the art; storyboard first for every store picture. | `hands`, `no-text`, `storyboard`; after: file size, `ART` list and a signed QA record in `_art/sets/qa.json` with every check in `qa_checks` |
| Antigo culture (the Antigo character bible from the JRPG project, the Midwest distill of six research reports, the town's own newspapers) | Humor is gentle, situational and deadpan, aimed at the situation or the software, never the town, its faiths or rural life. Warmth shows in actions, not speeches. Every disagreeing side gets a fair point. Struggles are weather, paired with a real local strength. Show the moral, never state it. No therapy-speak, no diagnoses, no current politics, no business as a villain. No invented church, fish-fry or supper-club names. No real townspeople without fresh written consent. Local phrases wait for Christian's OK. Full guide: docs/REGIONS.md. | FAIL: hype words, sales promises, therapy-speak, diagnoses, politics, rural slurs (Amish, hillbilly, flyover), herb health claims, real names without consent, region fields with nothing to show them, unsourced phrases. WARN: stated morals, local poverty/health/crime numbers, religious words in balloons, invented venues, beach/ski examples, unconfirmed phrases, cost not in the first two sentences |

What stays human: whether a joke lands, whether a face reads as the feeling, and whether a picture is warm. The lint
catches the rule breaks so the human look can go to those.

Workflow per picture: storyboard with `feel` lines, then `node tools/scene-lint.js --before <id>` clean, then draw, then
`node tools/scene-lint.js --qa <id>` prints the checklist, then the checks get recorded in `qa.json`, and finally `--after` is clean.

## QA: reject on any of these

Style
- [ ] Looks like a hand-painted picture book: ink outlines with a slight wobble, flat gouache color, paper grain.
- [ ] Not glossy, airbrushed, 3D, photoreal or "AI sheen"; no cinematic lighting.
- [ ] Faces have real eyes (whites, colored iris, highlight), expressive brows and mouths. No solid dot eyes, no one-line mouths.
- [ ] Every face shows the emotion the scene asked for.
- [ ] Colors stay in the Supper Club palette.

Set and blocking (compare against the empty set picture and the storyboard)
- [ ] The room matches its plan and empty set: every wall, door, window, shelf and prop in its place, same colors.
- [ ] Each person stands where the storyboard puts them, facing the right way, holding the right things.
- [ ] Nothing contradicts the continuity log (something sold, fixed, moved or added stays that way).
- [ ] Each body matches its `feel` and the speech balloons: posture, hands, torso facing and gaze all say the same thing as the face. No mixed signals unless they are the joke.
- [ ] Nobody points a finger, pen or marker at a person (open palm instead); pointing at things is fine. Teasing is an eyebrow raise and closed smile, not a one-sided smirk.

Characters (compare against the lineup)
- [ ] Walt: pear-shaped, bald pink crown, gray walrus mustache, glasses on head, brandy/pine plaid, pine suspenders, cream mug.
- [ ] Sam: tallest of the crew, shaggy blond tufts, freckles, pine hoodie, mustard lanyard, cuffed jeans, gray scanner.
- [ ] June: brown skin, high puff bun with pine scarf bow, gold hoops, pencil behind right ear, mustard cardigan, pine trousers, tablet.
- [ ] June's expression fits the scene: usually a closed-mouth or soft smile, not the wide open grin every time (Christian, Dec 4 2026).
- [ ] Veronica: chestnut waves, tortoiseshell glasses, pine blazer and cropped trousers, cream blouse, portfolio.
- [ ] Augustus: 86, very tall, stooped, white wispy hair and short beard, round gold specs, navy double-breasted blazer, walnut cane.
- [ ] Roscoe: wiry, toothy grin, gray temples and a stray curl, mustard/brandy houndstooth coat, pine knit tie, spilling briefcase.
- [ ] Sizes match the proportion sheet in EVERY picture (Christian, Dec 3: "we want consistent sizes"): order June, Walt, Roscoe, Veronica and Augustus, Sam, with the gaps visible (Roscoe a clear 4 inches under Veronica, Sam the tallest). Drift fails.
- [ ] Styles match the lineup ("and styles"): hairstyles (June's HIGH PUFF BUN with the bow on top, not loose curls; Walt bald on top with gray sides), outfits, colors and the art style itself. Drift fails; nobody gained or lost an accessory.
- [ ] Count hands and arms: every person has exactly two arms and two hands (and five fingers on each visible hand); no extra or floating hands.
- [ ] Veronica: curvy figure but modest, professional clothes and framing.

AI errors (zoom in to 100% and check every object, not just faces; Christian caught a hollow book, Dec 3)
- [ ] Solid objects are solid: books closed and whole (no hollow or open-box books), mugs and glasses have a bottom and a handle that joins, chairs and stools have the right number of legs touching the floor.
- [ ] Nothing melts, fuses or floats: props held in a hand actually touch the fingers, no object merges into a body or the furniture, no doubled or half-drawn items.
- [ ] Pairs match: both shoes, both earrings, both lenses of glasses, both suspender straps.
- [ ] Faces: two eyes looking the same way, teeth and pupils clean, no smeared or extra features; glasses sit on the face or the head, not both.
- [ ] Hands: five fingers, no fused or bent-backward fingers, no third hand behind a prop.
- [ ] Background: shelves, windows and door frames line up; no warped perspective, no gibberish marks that read as text.

Staging (sitcom stills)
- [ ] The characters play to each other. Nobody looks at the viewer unless the scene is a deliberate fourth-wall break for a direct lesson.

Content
- [ ] No words, letters or numbers anywhere (screens, papers, spines, signs).
- [ ] No logos or real places or people. Roscoe looks original, nothing borrowed from a TV lawyer.
- [ ] Screens face the person using them; when the screen matters the camera is behind them looking over their shoulders. Reject any picture where people sit behind a screen that faces us.
- [ ] Everyone is drawn warmly and professionally; mentors are never sexualized.

## Changing the look

If the style or a character changes, update `prompts.json` first, make a new lineup, get it approved, replace `ref-lineup.png`, then redraw. Mentor pictures used by the lessons badge also carry face points (`face:[x,y]` at 720x480) in `app/basics-data.js`; update them when a mentor picture is redrawn.

## Small misses the Dec 25 2026 check found

Look for these on every new picture, before it is saved:
- [ ] The store's round wall clock and the back-room time clock both have two hands. ChatGPT often leaves them off.
- [ ] No black rounded corners, dark top line or white strip down a side. They come from saving a screenshot of ChatGPT's viewer; crop inside the picture.
- [ ] Augustus's walnut cane has a straight shaft and a round brass knob, never a crook handle.
- [ ] June has her yellow pencil behind her right ear.
- [ ] The back room shows both the time clock and the broom closet when that wall is in view.
- [ ] The storefront is the locked one (`set-shop-E.webp`): hanging wooden sign on an iron bracket, no yellow sign board.
