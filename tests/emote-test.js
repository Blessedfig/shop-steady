// Run: node tests/emote-test.js
// Emotes (Christian chose 6 cast x 6 faces, Dec 5 2026): every face file is there, square, and the app's lists match the data file.
const fs = require('fs'),
  path = require('path');
const root = path.join(__dirname, '..');
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const E = JSON.parse(fs.readFileSync(path.join(root, 'app/art/emotes/emotes.json'), 'utf8'));
const who = Object.keys(E.faces);
ok(who.length === 6 && E.moods.length === 6, '6 characters x 6 moods in emotes.json');
ok(
  who.every(w => E.moods.every(m => E.faces[w][m])),
  'every character has a drawing note for every mood',
);
// webp size from the VP8/VP8L/VP8X header
function size(buf) {
  const t = buf.toString('ascii', 12, 16);
  if (t === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  if (t === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
  }
  if (t === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  return [0, 0];
}
const missing = [],
  odd = [];
for (const w of who)
  for (const m of E.moods) {
    const f = path.join(root, 'app/art/emotes', w + '-' + m + '.webp');
    if (!fs.existsSync(f)) {
      missing.push(w + '-' + m);
      continue;
    }
    const b = fs.readFileSync(f),
      [x, y] = size(b);
    if (b.toString('ascii', 0, 4) !== 'RIFF' || x !== y || x < 128) odd.push(w + '-' + m + ' ' + x + 'x' + y);
  }
ok(
  !missing.length,
  'all 36 emote pictures are in app/art/emotes' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''),
);
ok(!odd.length, 'each is a square webp at least 128 px' + (odd.length ? ' (' + odd.join(', ') + ')' : ''));
const shell = fs.readFileSync(path.join(root, 'app/shell.js'), 'utf8');
const list = name =>
  (shell.match(new RegExp(name + ' = \\[([^\\]]*)\\]')) || [null, ''])[1]
    .replace(/'/g, '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
ok(JSON.stringify(list('EMO_WHO')) === JSON.stringify(who), 'A.emote knows the same six characters');
ok(JSON.stringify(list('EMO_MOODS')) === JSON.stringify(E.moods), 'A.emote knows the same six moods');
// moods used in comic balloons are real moods
const data =
  fs.readFileSync(path.join(root, 'app/backroom-data.js'), 'utf8') +
  fs.readFileSync(path.join(root, 'app/sitcom-data.js'), 'utf8');
const used = [...data.matchAll(/\['(\w+)','(?:[^'\\]|\\.)*', \d+, '(\w+)'\]/g)].map(m => [m[1], m[2]]);
ok(
  used.length > 0 && used.every(([w, m]) => who.includes(w) && E.moods.includes(m)),
  'comic balloons use known characters and moods (' + used.length + ' found)',
);
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
