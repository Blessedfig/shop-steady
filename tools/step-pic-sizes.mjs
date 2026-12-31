// Writes each step picture's size into app/step-pics-data.js, so a lesson holds the space for a picture before it loads
// and the page never jumps while someone is reading. Runs at the end of draw-step-pics.mjs and shoot-step-pics.mjs.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');

function size(file) {
  const b = readFileSync(join(APP, 'art/steps', file));
  if (file.endsWith('.svg')) return Number(/ width="600" height="(\d+)"/.exec(b.toString('utf8'))[1]);
  const kind = b.toString('latin1', 12, 16);
  // the two webp headers a browser's canvas writes; every shot is 780 wide
  const [w, h] =
    kind === 'VP8 '
      ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
      : kind === 'VP8X'
        ? [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]
        : [0, 0];
  if (w !== 780) throw new Error(file + ' is not 780 wide (' + kind + ' ' + w + ')');
  return h;
}

export function writeSizes() {
  const files = readdirSync(join(APP, 'art/steps')).filter(f => /\.(svg|webp)$/.test(f));
  const list = files.map(f => `'${f.replace('.svg', '')}':${size(f)}`);
  const rows = [];
  for (let i = 0; i < list.length; i += 8) rows.push('    ' + list.slice(i, i + 8).join(', '));
  const data = join(APP, 'step-pics-data.js');
  const src = readFileSync(data, 'utf8');
  const out = src.replace(/const TALL = \{[^}]*\};/, () => `const TALL = {\n${rows.join(',\n')}\n  };`);
  if (!/const TALL = \{/.test(src)) throw new Error('step-pics-data.js has no TALL list');
  if (out !== src) writeFileSync(data, out);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeSizes();
