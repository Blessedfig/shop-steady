#!/usr/bin/env node
// Draws the example pictures that sit under a lesson's steps (app/art/steps/*.svg). Run it after changing a drawing:
//
//   node tools/draw-step-pics.mjs
//
// Why code and not painted art: these pictures teach someone to recognize a real thing, so every digit, stamp and
// corner has to be right. Painted pictures get those wrong. Rules for a new one:
//   - 600 wide. It shows about 300 wide on a phone, so words inside a picture are 26 or bigger; everything else goes in
//     the numbered key under the picture (the step's `pic.key` in the lesson data), which is real text.
//   - Made-up books, shops and people only. Never copy a real site's or publisher's page.
//   - The fact each picture shows needs a source in the lesson.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'art', 'steps');
const PINE = '#1B4332', BRANDY = '#A8461A', MUSTARD = '#F2C14E', INK = '#2A2620', PAPER = '#FBF6E9', EDGE = '#B9AB8C', DESK = '#E9EFE9', CLOTH = '#3F6B57';
const SERIF = "Georgia,'Times New Roman',serif", SANS = "'Work Sans','Segoe UI',Helvetica,Arial,sans-serif", HAND = "'Bradley Hand','Segoe Print','Comic Sans MS',cursive";

// ---------- small parts ----------
const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${o.font || SERIF}" font-size="${o.size || 26}" font-weight="${o.weight || 400}" fill="${o.fill || INK}" text-anchor="${o.anchor || 'start'}"${o.italic ? ' font-style="italic"' : ''}${o.extra || ''}>${s}</text>`;
const rect = (x, y, w, h, fill, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r || 0}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 2}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.extra || ''}/>`;
const path = (d, fill, o = {}) => `<path d="${d}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 2}" stroke-linejoin="round" stroke-linecap="round"` : ''}${o.extra || ''}/>`;
const lines = (x, y, w, n, gap = 18, color = '#CFC4A8') => Array.from({ length: n }, (_, i) => rect(x, y + i * gap, i === n - 1 ? w * 0.6 : w, 5, color, { r: 2 })).join('');
// A numbered dot: the same number starts a line in the key under the picture.
const dot = (x, y, n) => `<circle cx="${x}" cy="${y}" r="21" fill="${BRANDY}" stroke="#fff" stroke-width="4"/>` + text(x, y + 10, n, { font: SANS, size: 28, weight: 800, fill: '#fff', anchor: 'middle' });
const ring = (x, y, rx, ry = rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${BRANDY}" stroke-width="5"/>`;
const tick = (x, y) => `<circle cx="${x}" cy="${y}" r="22" fill="#276B4E" stroke="#fff" stroke-width="4"/>` + path(`M${x - 10},${y} l7,8 l13,-15`, 'none', { stroke: '#fff', sw: 5 });
const cross = (x, y) => `<circle cx="${x}" cy="${y}" r="22" fill="#B3261E" stroke="#fff" stroke-width="4"/>` + path(`M${x - 8},${y - 8} l16,16 M${x + 8},${y - 8} l-16,16`, 'none', { stroke: '#fff', sw: 5 });
// Each digit is placed by hand, so the ring sits on the right number in any font.
const numberLine = (x, y, digits, low, step = 33) => digits.map((d, i) => text(x + i * step, y, d, { size: 27, anchor: 'middle', weight: d === low ? 700 : 400 }) + (d === low ? ring(x + i * step, y - 9, 16, 21) : '')).join('');
const svg = (h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 ${h}" width="600" height="${h}">\n${rect(0, 0, 600, h, DESK, { r: 18 })}\n${body.flat(9).filter(Boolean).join('\n')}\n</svg>\n`;

// ---------- the pictures ----------
const PICS = {
  // The copyright page: the back of the title page, on the left when the book is open.
  'rare-copyright': svg(470, [
    rect(60, 24, 480, 430, PAPER, { stroke: EDGE }),
    text(300, 76, 'Harbor &amp; Pine Books', { anchor: 'middle', size: 30, weight: 700 }), text(300, 110, 'New York', { anchor: 'middle' }),
    text(300, 172, 'Copyright © 1994 by Anna Reed', { anchor: 'middle' }), text(300, 208, 'All rights reserved.', { anchor: 'middle' }),
    text(300, 244, 'Printed in the United States', { anchor: 'middle' }),
    text(300, 314, 'First Edition', { anchor: 'middle', size: 32, weight: 700 }),
    numberLine(152, 392, ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1'], '1'),
    dot(92, 66, 1), dot(92, 304, 2), dot(92, 382, 3),
  ]),
  // Four number lines, one under the other. The ringed digit is the lowest.
  'rare-numberline': svg(520, [
    [[['10', '9', '8', '7', '6', '5', '4', '3', '2', '1'], '1', '1st printing', ''],
      [['1', '3', '5', '7', '9', '10', '8', '6', '4', '2'], '1', '1st printing', ''],
      [['10', '9', '8', '7'], '7', '7th printing', 'First Edition'],
      [['2', '3', '4', '5', '6', '7', '8', '9'], '2', '1st printing', 'First Edition']].map(([d, low, say, words], i) => {
      const y = 18 + i * 124;
      return [rect(64, y, 352, 110, PAPER, { stroke: EDGE, r: 4 }), words ? text(240, y + 40, words, { anchor: 'middle', weight: 700 }) : '',
        numberLine(240 - (d.length - 1) * 16.5, y + (words ? 85 : 65), d, low), dot(36, y + 55, i + 1),
        i === 3 ? text(506, y + 84, 'here only', { font: SANS, weight: 700, anchor: 'middle', fill: BRANDY }) : '',
        text(506, y + (i === 3 ? 50 : 64), say, { font: SANS, weight: 700, anchor: 'middle', fill: i === 2 ? '#B3261E' : '#276B4E' })];
    }),
  ]),
  // Left: the front jacket flap. Right: the back of the book, so the spine is on the right and the stamp sits by it.
  'rare-bookclub': svg(440, [
    rect(24, 40, 262, 360, CLOTH, { r: 4 }), rect(24, 48, 226, 344, '#FFFDF6', { stroke: EDGE }),
    rect(148, 62, 88, 40, 'none', { stroke: BRANDY, sw: 4, dash: '9 7', r: 6 }), lines(46, 128, 180, 9, 20),
    text(137, 346, 'Book Club', { anchor: 'middle', weight: 700 }), text(137, 376, 'Edition', { anchor: 'middle', weight: 700 }),
    dot(120, 82, 1), dot(40, 330, 2),
    rect(322, 40, 254, 360, '#7C3B32', { r: 5 }), rect(544, 40, 32, 360, '#6A3029', { r: 5 }), path('M536,42 V398', 'none', { stroke: '#5A2720', sw: 5 }),
    // the stamp at its real size, then a magnified look at it: a dent, no ink
    `<circle cx="512" cy="372" r="7" fill="#682F27"/><path d="M506,376 a7,7 0 0 0 12,0" fill="none" stroke="#A9655A" stroke-width="2"/>`,
    path('M505,362 L462,282 M519,364 L488,262', 'none', { stroke: '#fff', sw: 3 }),
    `<circle cx="426" cy="222" r="76" fill="#7C3B32" stroke="#fff" stroke-width="7"/><circle cx="426" cy="222" r="34" fill="#642C25"/><path d="M394,234 a34,34 0 0 0 64,0" fill="none" stroke="#B9776B" stroke-width="6"/><path d="M396,206 a34,34 0 0 1 60,0" fill="none" stroke="#45190F" stroke-width="6"/>`,
    dot(352, 158, 3),
  ]),
  'rare-condition': svg(690, (() => {
    const cell = i => [14 + (i % 2) * 292, 14 + Math.floor(i / 2) * 224], box = (i, inner) => { const [x, y] = cell(i); return `<g transform="translate(${x},${y})">${rect(0, 0, 280, 212, '#fff', { r: 12 })}${inner}${dot(32, 32, i + 1)}</g>`; };
    const flap = clipped => rect(70, 28, 190, 184, CLOTH) + path(clipped ? 'M70,40 H190 L238,88 V212 H70 Z' : 'M70,40 H238 V212 H70 Z', '#FFFDF6', { stroke: EDGE }) + lines(88, 118, 126, 5, 19)
      + (clipped ? path('M190,40 L238,88', 'none', { stroke: BRANDY, sw: 5 }) : text(230, 74, '$21.95', { anchor: 'end', weight: 700 }));
    const page = inner => rect(70, 24, 180, 176, '#F6EDD6', { stroke: EDGE }) + lines(88, 48, 144, 8, 18, '#A89C80') + inner;
    // foxing: scattered rust-brown spots of uneven size, soft at the edge
    const spots = [[96, 60, 5], [118, 92, 3], [140, 52, 7], [161, 118, 4], [182, 78, 6], [204, 142, 8], [226, 60, 4], [102, 150, 7], [132, 172, 4], [168, 160, 5], [220, 104, 3], [236, 180, 5], [148, 138, 3], [190, 186, 4], [84, 112, 4], [214, 40, 3], [178, 44, 3], [112, 122, 2], [198, 110, 2.5], [88, 186, 3]]
      .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r * 1.7}" fill="#C08A4A" opacity=".35"/><circle cx="${x}" cy="${y}" r="${r}" fill="#9A5A22" opacity=".8"/>`).join('');
    // a water stain dries with a darker tide line at its edge
    const stain = path('M250,96 C214,88 206,126 176,130 C146,134 140,166 118,172 C104,178 104,190 100,200 H250 Z', '#D9BF8C', { extra: ' opacity=".6"' }) + path('M250,96 C214,88 206,126 176,130 C146,134 140,166 118,172 C104,178 104,190 100,200', 'none', { stroke: '#8F6A33', sw: 4 });
    const loose = path('M150,62 L48,78 V190 L150,178 Z', '#F6EDD6', { stroke: EDGE }) + path('M150,62 L252,78 V190 L150,178 Z', '#F6EDD6', { stroke: EDGE }) + path('M150,62 V178', 'none', { stroke: '#8C7D5E', sw: 4 })
      + `<g transform="rotate(11 200 110)">${rect(166, 34, 88, 116, '#FFFDF6', { stroke: '#8C7D5E', sw: 3 })}${lines(178, 54, 64, 5, 17, '#A89C80')}</g>` + path('M66,102 l66,-9 M66,122 l66,-9 M66,142 l66,-9 M66,162 l44,-6', 'none', { stroke: '#A89C80', sw: 5 });
    // mold: soft gray-green fuzz, not flat spots like foxing
    const fuzz = [[96, 96, 26], [122, 122, 18], [218, 158, 28], [190, 172, 16], [226, 74, 14]].map(([x, y, r]) => Array.from({ length: 22 }, (_, k) => { const a = k * 2.4, d = r * Math.sqrt((k + 1) / 22);
      return `<circle cx="${(x + Math.cos(a) * d).toFixed(1)}" cy="${(y + Math.sin(a) * d).toFixed(1)}" r="${(r / 4.2).toFixed(1)}" fill="${k % 3 ? '#8FA08C' : '#C9D2C4'}" opacity=".85"/>`; }).join('')).join('');
    const moldy = rect(70, 24, 180, 176, '#7C3B32', { r: 4 }) + rect(70, 24, 16, 176, '#5A2720', { r: 4 }) + rect(112, 50, 116, 5, MUSTARD) + rect(112, 62, 116, 5, MUSTARD) + fuzz;
    return [box(0, flap(false)), box(1, flap(true)), box(2, page(spots)), box(3, page(stain)), box(4, loose), box(5, moldy)];
  })()),
  // Three made-up listings for one made-up book. Deliberately no real site's design.
  'rare-sold': svg(470, [
    [['Asking', '$150', '1st printing, jacket', '#6B6B6B', false], ['Sold', '$9', 'Book club edition', '#276B4E', false], ['Sold', '$40', '1st printing, jacket', '#276B4E', true]].map(([tag, price, what, color, good], i) => {
      const y = 16 + i * 149;
      return [rect(64, y, 520, 138, '#fff', { r: 12, stroke: good ? '#276B4E' : '#D8E0DA', sw: good ? 6 : 2 }), rect(84, y + 17, 72, 104, CLOTH, { r: 3 }), rect(84, y + 17, 9, 104, PINE), rect(102, y + 36, 42, 5, MUSTARD), rect(102, y + 48, 42, 5, MUSTARD),
        text(176, y + 46, 'The Lake Road', { weight: 700, size: 28 }), text(176, y + 82, what, { font: SANS }), text(176, y + 118, `${tag} ${price}`, { font: SANS, size: 30, weight: 800, fill: color }),
        good ? tick(548, y + 104) : cross(548, y + 104), dot(32, y + 69, i + 1)];
    }),
  ]),
  // The photos a dealer needs to give an opinion.
  'rare-dealer': svg(420, [
    [['jacket', 0], ['page', 1], ['flap', 2], ['wear', 3]].map(([k, i]) => {
      const x = 20 + (i % 2) * 288, y = 18 + Math.floor(i / 2) * 198;
      const inner = { jacket: rect(86, 18, 104, 148, CLOTH, { r: 3 }) + rect(86, 18, 12, 148, PINE) + rect(110, 44, 66, 6, MUSTARD) + rect(110, 58, 66, 6, MUSTARD) + `<circle cx="143" cy="112" r="22" fill="${MUSTARD}"/>`,
        page: rect(56, 14, 184, 156, PAPER, { stroke: EDGE }) + lines(82, 34, 132, 3, 16) + text(148, 112, 'First Edition', { anchor: 'middle', size: 24, weight: 700 }) + text(148, 150, '5 4 3 2 1', { anchor: 'middle' }),
        flap: rect(86, 14, 128, 156, '#FFFDF6', { stroke: EDGE }) + text(206, 48, '$21.95', { anchor: 'end', size: 26, weight: 700 }) + lines(100, 72, 98, 5, 18),
        // a chip: a piece of the jacket is gone and the board shows through
        wear: rect(86, 18, 110, 154, '#B98A5A', { r: 3 }) + path('M86,18 H142 l6,14 l14,2 l4,16 l16,4 l14,12 V172 H86 Z', CLOTH, { stroke: '#F3EBDA', sw: 3 }) + rect(86, 18, 12, 154, PINE) + rect(110, 84, 66, 6, MUSTARD) + rect(110, 98, 66, 6, MUSTARD) + ring(176, 42, 36, 34) }[k];
      return `<g transform="translate(${x},${y})">${rect(0, 0, 272, 186, '#fff', { r: 10, stroke: '#D8E0DA' })}${inner}${dot(30, 30, i + 1)}</g>`;
    }),
  ]),
  // Left: a price sticker pulls the jacket's surface off. Right: the book open at the back, price in pencil on the loose endpaper.
  'rare-price': svg(420, [
    rect(24, 40, 190, 300, CLOTH, { r: 4 }), rect(24, 40, 16, 300, PINE, { r: 4 }), rect(66, 78, 122, 8, MUSTARD), rect(66, 96, 122, 8, MUSTARD),
    path('M92,214 l22,-14 l34,6 l30,-4 l10,26 l-8,30 l-36,10 l-40,-6 l-16,-22 Z', '#F3EBDA', { stroke: '#D7C9A8' }),
    `<g transform="rotate(-14 150 220)">${rect(112, 178, 92, 54, '#FF9F43', { r: 6 })}${text(158, 215, '$45', { font: SANS, size: 32, weight: 800, anchor: 'middle' })}</g>`, cross(192, 60), dot(44, 372, 1),
    rect(242, 40, 344, 300, '#7C3B32', { r: 6 }), rect(250, 48, 162, 284, PAPER, { stroke: EDGE }), rect(416, 48, 162, 284, '#EFE5CC', { stroke: EDGE }), path('M414,46 V334', 'none', { stroke: '#8C7D5E', sw: 5 }),
    rect(486, 48, 92, 284, '#FFFDF6', { stroke: EDGE }), lines(500, 74, 62, 9, 20),
    text(264, 88, '$45', { font: HAND, size: 34, fill: '#6A6A6A' }), text(264, 122, '1st print', { font: HAND, size: 26, fill: '#6A6A6A' }), dot(386, 82, 2),
    rect(310, 190, 76, 172, '#fff', { stroke: EDGE }), text(348, 342, '$45', { font: SANS, weight: 700, anchor: 'middle' }), dot(286, 366, 3), tick(560, 372),
  ]),
  // A closed, locked case, and the slip that remembers where a book came from.
  'rare-keep': svg(400, [
    rect(22, 40, 280, 320, '#6B4A2B', { r: 8 }), rect(38, 56, 248, 288, '#F3E8D2'), rect(38, 192, 248, 12, '#6B4A2B'),
    [[56, 96, 30, CLOTH], [90, 84, 26, '#7C3B32'], [120, 104, 34, '#2F4A6B'], [158, 90, 28, '#8A6A1F'], [190, 100, 32, '#4C3A5E']].map(([x, y, w, c]) => rect(x, y, w, 192 - y, c, { r: 2 }) + rect(x + 5, y + 16, w - 10, 5, MUSTARD)),
    [[56, 244, 34, '#7C3B32'], [94, 236, 28, '#2F4A6B'], [126, 250, 32, CLOTH]].map(([x, y, w, c]) => rect(x, y, w, 344 - y, c, { r: 2 }) + rect(x + 5, y + 16, w - 10, 5, MUSTARD)),
    rect(38, 56, 248, 288, '#DDEBF0', { extra: ' opacity=".28"' }), path('M162,56 V344', 'none', { stroke: '#6B4A2B', sw: 8 }), path('M60,150 L120,74 M206,300 L262,226', 'none', { stroke: '#fff', sw: 6, extra: ' opacity=".7"' }),
    path('M150,214 v-14 a12,12 0 0 1 24,0 v14', 'none', { stroke: '#8A8F92', sw: 6 }), rect(143, 212, 38, 32, '#C79A2B', { r: 5, stroke: '#7A5C12' }), dot(36, 44, 1),
    `<g transform="rotate(2 450 200)">${rect(326, 66, 256, 260, '#fff', { stroke: EDGE })}${text(342, 108, 'Bought from', { font: SANS, weight: 700, size: 26 })}${text(342, 146, 'Elm St. estate', { font: HAND, size: 27, fill: '#2F4A6B' })}${text(342, 194, 'Date', { font: SANS, weight: 700, size: 26 })}${text(420, 194, 'Dec 5', { font: HAND, size: 27, fill: '#2F4A6B' })}${text(342, 242, 'Paid', { font: SANS, weight: 700, size: 26 })}${text(420, 242, '$12', { font: HAND, size: 27, fill: '#2F4A6B' })}${text(342, 290, 'Price', { font: SANS, weight: 700, size: 26 })}${text(420, 290, '$40', { font: HAND, size: 27, fill: '#2F4A6B' })}</g>`, dot(334, 58, 2),
  ]),
};

mkdirSync(OUT, { recursive: true });
for (const [id, body] of Object.entries(PICS)) writeFileSync(join(OUT, id + '.svg'), body);
console.log(`Drew ${Object.keys(PICS).length} pictures in app/art/steps`);
