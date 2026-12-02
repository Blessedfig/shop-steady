// Prints the exact ChatGPT message for one picture in app/art/guides/prompts.json, so every picture uses the
// same locked style and the same character lines, word for word.  node tools/art-prompt.js <id>   (no id: list them)
const d = require('../app/art/guides/prompts.json');
const id = process.argv[2], img = d.images.find(i => i.id === id);
if (!img){ console.log('Pictures: ' + d.images.map(i => i.id).join(', ')); process.exit(id ? 1 : 0); }
const size = img.size === '1024x1024' ? 'Create a square image (1024x1024).' : 'Create a landscape image (1536x1024).';
console.log([size, d.style, 'Setting: ' + d.settings[img.setting || 'shop'], 'Characters: ' + (img.cast || []).map(c => d.cast[c]).join(' '), 'The picture: ' + img.prompt].join(' '));
