// Prints the exact ChatGPT message for one picture, built from the art bible (app/art/guides/prompts.json):
// size + locked style + reference line + setting + the exact sheet of each character in it + the one scene line.
// Only the scene line ever differs between pictures. Also prints which reference image(s) to attach.
//   node tools/art-prompt.js <id>        (ids from "images" or "tests"; no id lists them)
const d = require('../app/art/guides/prompts.json');
const all = d.images.concat(d.tests || []);
const id = process.argv[2],
  img = all.find(i => i.id === id);
if (!img) {
  console.log('Pictures: ' + all.map(i => i.id).join(', '));
  process.exit(id ? 1 : 0);
}
const size = img.size === '1024x1024' ? 'Create a square image (1024x1024).' : 'Create a landscape image (1536x1024).';
const refs = img.ref_for ? [] : [...new Set((img.cast || []).map(c => d.refs[c]).filter(Boolean))];
console.log(
  [
    size,
    d.style,
    refs.length ? d.reference_line : '',
    'Setting: ' + d.settings[img.setting || 'shop'],
    'Characters: ' + (img.cast || []).map(c => d.cast[c]).join(' '),
    'The scene: ' + img.prompt,
  ]
    .filter(Boolean)
    .join(' '),
);
console.error(
  'Attach: ' +
    (refs.length
      ? refs.map(r => 'app/art/guides/ref-' + r + '.png').join(' + ')
      : '(none: this picture IS a reference sheet)'),
);
