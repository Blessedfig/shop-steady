// Build the ChatGPT message for one painted icon sheet: node tools/icon-prompt.js a|b
// Uses the locked style block from app/art/guides/prompts.json (never retype it). Attach ref-lineup.png too.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const style = JSON.parse(fs.readFileSync(path.join(root, 'app/art/guides/prompts.json'), 'utf8')).style;
const icons = JSON.parse(fs.readFileSync(path.join(root, 'app/art/icons/icons.json'), 'utf8')).sheets;
const id = process.argv[2]; const list = icons[id];
if (!list) { console.error('usage: node tools/icon-prompt.js ' + Object.keys(icons).join('|')); process.exit(1); }
const lines = list.map(([, d], i) => `${i + 1}. ${d}`).join('\n');
console.log(`Make one square image: a sheet of 15 small app icons in the attached picture's art style, laid out in a tidy grid of 5 columns and 3 rows, read left to right, top to bottom.

STYLE (locked, applies to every icon):
${style}

ICON RULES: each icon is ONE simple object, centered in its own cell with wide empty margins, nothing crossing into another cell, no frames or boxes around the cells. Plain flat cream background (#FBF3E4) everywhere, no shadows on the background, no scenery. Bold, simple shapes with the visible hand-drawn ink outline, readable when shrunk to the size of a fingertip. Same outline weight, same light direction and same palette for all 15. People appear only where listed, as simple friendly figures. No words, letters or numbers anywhere.

THE 15 ICONS, in order:
${lines}`);
