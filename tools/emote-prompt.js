// Builds the ChatGPT message for one character's emote sheet: node tools/emote-prompt.js walt
const fs = require('fs'),
  path = require('path');
const root = path.join(__dirname, '..');
const P = JSON.parse(fs.readFileSync(path.join(root, 'app/art/guides/prompts.json'), 'utf8'));
const E = JSON.parse(fs.readFileSync(path.join(root, 'app/art/emotes/emotes.json'), 'utf8'));
const who = process.argv[2];
if (!E.faces[who]) {
  console.error('usage: node tools/emote-prompt.js <' + Object.keys(E.faces).join('|') + '>');
  process.exit(1);
}
const NAME = who.toUpperCase();
const pos = ['top left', 'top middle', 'top right', 'bottom left', 'bottom middle', 'bottom right'];
const cells = E.moods
  .map((m, i) => i + 1 + ') ' + pos[i] + ', ' + E.labels[m].toLowerCase() + ': ' + E.faces[who][m] + '.')
  .join(' ');
const msg =
  'Create a landscape image (1536x1024). ' +
  P.style +
  ' ' +
  P.reference_line +
  ' Character: ' +
  ((E.cast_override || {})[who] || P.cast[who]) +
  ' The picture: an expression sheet of ' +
  NAME +
  ' only, six head-and-shoulders portraits of the same person arranged in a neat grid of 3 columns and 2 rows, ' +
  'each portrait centered in its own equal square cell on a plain flat cream background (#FBF3E4), with clear empty space between cells and no borders, frames, labels or text. ' +
  'In every cell the head is the same size and at the same height, facing about three-quarters toward the viewer, and the face fills most of the cell so it still reads as a tiny icon. ' +
  'The face, hair, glasses, accessories and outfit must be identical in all six cells; only the expression and the small gesture change. ' +
  cells +
  ' Hands: show a hand only in a cell that mentions one; each visible hand has five fingers and belongs to the right arm. No props except those named. No words, letters or numbers anywhere.';
console.log(msg);
