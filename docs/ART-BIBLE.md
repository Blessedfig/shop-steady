# Downtown Stube art bible

The guides, lessons and story use one cast in one style. These rules make picture number 1,000 look like it came from the same illustrator as picture number 1.

## The kit

| Piece | Where | Rule |
|---|---|---|
| Locked style block | `style` in `app/art/guides/prompts.json` | Never retype, shorten or "improve" it inside a prompt. Change it only in the file, on purpose, with Christian's OK. |
| Character sheets | `cast` in the same file | One exact sheet each for Walt, Sam, June, Margot, Augustus, Roscoe: face, eyes, hair, body, outfit, colors, prop. |
| Settings | `settings` | Shop, Margot's high-rise office, Augustus's den, Roscoe's strip-mall office, plain lineup backdrop. |
| Master reference | `app/art/guides/ref-lineup.png` | The approved six-character lineup. Attach it to every prompt. |
| Template | `node tools/art-prompt.js <id>` | Builds the whole message. Only the scene line differs between pictures. |

## Making a picture

1. Add the picture to `images` in `prompts.json`: `id`, `size`, `setting`, `cast`, `where`, and a one or two sentence `prompt` (the scene line). Say what each face feels.
2. Run `node tools/art-prompt.js <id>`. It prints the message and names the file to attach.
3. Open a **brand-new ChatGPT chat**. Never reuse one; it drifts.
4. Attach `ref-lineup.png`, paste the message exactly, send.
5. Run the QA check below. Reject and regenerate in a new chat if anything fails. Do not "fix it" by chatting in the same thread.
6. Save as `app/art/guides/<id>.webp` (720x480 landscape, 600x600 square) and add the id to `ART` in `app/guides-data.js`.

## QA: reject on any of these

Style
- [ ] Looks like a hand-painted picture book: ink outlines with a slight wobble, flat gouache color, paper grain.
- [ ] Not glossy, airbrushed, 3D, photoreal or "AI sheen"; no cinematic lighting.
- [ ] Faces have real eyes (whites, colored iris, highlight), expressive brows and mouths. No solid dot eyes, no one-line mouths.
- [ ] Every face shows the emotion the scene asked for.
- [ ] Colors stay in the Supper Club palette.

Characters (compare against the lineup)
- [ ] Walt: pear-shaped, bald pink crown, gray walrus mustache, glasses on head, brandy/pine plaid, pine suspenders, cream mug.
- [ ] Sam: tallest of the crew, shaggy blond tufts, freckles, pine hoodie, mustard lanyard, cuffed jeans, gray scanner.
- [ ] June: brown skin, high puff bun with pine scarf bow, gold hoops, pencil behind right ear, mustard cardigan, pine trousers, tablet.
- [ ] Margot: chestnut waves, tortoiseshell glasses, pine blazer and cropped trousers, cream blouse, portfolio.
- [ ] Augustus: 86, very tall, stooped, white wispy hair and short beard, round gold specs, navy double-breasted blazer, walnut cane.
- [ ] Roscoe: wiry, toothy grin, gray temples and a stray curl, mustard/brandy houndstooth coat, pine knit tie, spilling briefcase.
- [ ] Heights match the lineup; nobody gained or lost an accessory.

Content
- [ ] No words, letters or numbers anywhere (screens, papers, spines, signs).
- [ ] No logos or real places or people. Roscoe looks original, nothing borrowed from a TV lawyer.
- [ ] Screens face the person using them; when the screen matters we look over their shoulder.
- [ ] Everyone is drawn warmly and professionally; mentors are never sexualized.

## Changing the look

If the style or a character changes, update `prompts.json` first, make a new lineup, get it approved, replace `ref-lineup.png`, then redraw. Mentor pictures used by the lessons badge also carry face points (`face:[x,y]` at 720x480) in `app/basics-data.js`; update them when a mentor picture is redrawn.
