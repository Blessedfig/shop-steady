#!/usr/bin/env node
// Draws the example pictures that sit under a lesson's steps (app/art/steps/*.svg). Run it after changing a drawing:
//
//   node tools/draw-step-pics.mjs
//
// Why code and not painted art: these pictures teach someone to recognize a real thing, so every digit, stamp and
// corner has to be right. Painted pictures get those wrong. Rules for a new one:
//   - 600 wide. It shows about 300 wide on a phone, so words inside a picture are 26 or bigger; everything else goes in
//     the numbered key under the picture (app/step-pics-data.js), which is real text.
//   - The drawings live in tools/step-pics/, one file per kind of lesson. Each file exports PICS = {name: svg}.
//   - Steps that name an app screen show the real screen instead: tools/shoot-step-pics.mjs.
//   - Made-up books, shops and people only. Never copy a real site's or publisher's page.
//   - The fact each picture shows needs a source in the lesson.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeSizes } from './step-pic-sizes.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'app', 'art', 'steps');

mkdirSync(OUT, { recursive: true });
let drawn = 0;
for (const f of readdirSync(join(HERE, 'step-pics')).filter(n => n !== 'parts.mjs')) {
  const { PICS } = await import('./step-pics/' + f);
  for (const [id, body] of Object.entries(PICS)) {
    // a bare & makes the whole picture fail to load
    if (/&(?!\w+;|#\d+;)/.test(body)) throw new Error(`${id}: write &amp; instead of &`);
    writeFileSync(join(OUT, id + '.svg'), body);
    drawn++;
  }
}
console.log(`Drew ${drawn} pictures in app/art/steps`);
writeSizes();
