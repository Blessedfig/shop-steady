// Cash at the counter: count it back (lesson drawer, counter-data.js), and the paper parts of Checking in a box (checkin, shift-data.js).
// The bills are plain sketches, never copies: only where each check sits is drawn. Places are from uscurrency.gov: the $100's
// thread runs left of the portrait and the $50's right of it; the watermark is in the blank space on the right of both.
import { BRANDY, CLOTH, EDGE, HAND, INK, MUSTARD, PINE, STEEL, WOOD, arrow, at, bubble, card, dot, path, rect, ring, svg, text, tick, words } from './parts.mjs';

const GREEN = '#C9DBC3', LEAF = '#6C8F68';
const bill = (x, y, n, o = {}) => at(x, y, rect(0, 0, o.w || 150, o.h || 66, GREEN, { stroke: LEAF, sw: 3, r: 3 }) + `<ellipse cx="${(o.w || 150) / 2}" cy="${(o.h || 66) / 2}" rx="20" ry="25" fill="#E6EFE2" stroke="${LEAF}" stroke-width="2"/>` + words(12, 28, n, { size: 26, fill: PINE }) + words((o.w || 150) - 10, (o.h || 66) - 9, n, { size: 26, fill: PINE, anchor: 'end' }), o.turn || 0);
const quarter = (x, y) => `<circle cx="${x}" cy="${y}" r="30" fill="#C9CDD0" stroke="${STEEL}" stroke-width="4"/>` + words(x, y + 9, '25¢', { size: 26, anchor: 'middle' });
const face = (x, y, faint) => `<g opacity="${faint ? 0.38 : 1}"><circle cx="${x}" cy="${y - 14}" r="22" fill="#7C9A78"/><path d="M${x - 34},${y + 42} q34,-56 68,0 Z" fill="#7C9A78"/></g>`;
const bigNote = (y, n, thread) => rect(20, y, 560, 230, '#E3ECDD', { stroke: LEAF, sw: 4, r: 4 }) + rect(34, y + 14, 532, 202, 'none', { stroke: '#A9C0A3', sw: 2 })
  + `<ellipse cx="270" cy="${y + 115}" rx="70" ry="88" fill="#F3F7F0" stroke="${LEAF}" stroke-width="3"/>` + face(270, y + 118) + face(446, y + 104, true) + words(48, y + 56, n, { size: 34, fill: PINE })
  + rect(thread, y + 4, 7, 222, '#8C7FA8', { extra: ' opacity=".75"' }) + words(556, y + 206, n, { size: 40, fill: '#B0672C', anchor: 'end' });

export const PICS = {
  'drawer-say': svg(290, [
    '<g transform="translate(0,-30)">', rect(330, 96, 236, 170, '#26332C', { r: 14 }), rect(344, 110, 208, 126, '#fff', { r: 6 }), words(358, 154, 'Total'), words(540, 154, '$14.50', { anchor: 'end' }), words(358, 202, 'Cash'), words(540, 202, '$20.00', { anchor: 'end' }), rect(424, 266, 48, 34, '#26332C'), rect(390, 296, 116, 14, '#26332C', { r: 6 }),
    bubble(24, 60, 270, ['“That\'s $14.50', 'out of twenty.”'], 60), dot(34, 60, 1), dot(330, 100, 2), '</g>',
  ]),
  // The till from above: bills in slots at the back, coins in cups at the front.
  'drawer-ontop': svg(370, [
    rect(24, 24, 552, 322, '#3A3F42', { r: 12 }), [0, 1, 2, 3, 4].map(i => rect(38 + i * 106, 38, 98, 190, '#565D61', { r: 5 }) + (i < 4 ? rect(47 + i * 106, 52, 80, 164, GREEN, { stroke: LEAF, r: 3 }) + words(87 + i * 106, 206, ['$20', '$10', '$5', '$1'][i], { anchor: 'middle', fill: PINE }) : '')),
    [0, 1, 2, 3].map(i => rect(38 + i * 133, 242, 125, 90, '#565D61', { r: 22 }) + [0, 1, 2].map(k => `<circle cx="${78 + i * 133 + k * 22}" cy="${288 + (k % 2) * 10}" r="${[20, 14, 17, 16][i]}" fill="${i === 3 ? '#B9743F' : '#C9CDD0'}" stroke="#7D8487" stroke-width="2"/>`)),
    at(168, 74, rect(0, 0, 330, 104, '#D8E8D1', { stroke: BRANDY, sw: 6, r: 4 }) + `<ellipse cx="165" cy="52" rx="32" ry="40" fill="#EEF5EA" stroke="${LEAF}" stroke-width="2"/>` + words(18, 40, '$20', { size: 32, fill: PINE }) + words(312, 90, '$20', { size: 32, fill: PINE, anchor: 'end' }), -4), dot(166, 74, 1), dot(60, 66, 2),
  ]),
  'drawer-countup': svg(300, [
    words(86, 76, 'Total', { anchor: 'middle' }), words(86, 120, '$14.50', { anchor: 'middle', size: 34 }), arrow(158, 108, 192, 108),
    quarter(234, 108), quarter(302, 108), arrow(346, 108, 382, 108), bill(410, 74, '$5'),
    [[10, '“$14.50…”', 1, 156], [194, '“fifteen…”', 2, 150], [404, '“…twenty.”', 3, 170]].map(([x, s, n, w]) => rect(x, 186, w + 10, 60, '#fff', { r: 16, stroke: PINE, sw: 3 }) + words(x + w / 2 + 5, 225, s, { anchor: 'middle' }) + dot(x + w / 2 + 5, 266, n)),
  ]),
  'drawer-bill': svg(530, [
    bigNote(24, '100', 168), rect(364, 28, 22, 222, '#3E6FB0', { extra: ' opacity=".85"' }), [48, 88, 128, 168, 208].map(y => rect(368, 24 + y - 20, 14, 14, '#9CC0EA', { r: 3 })),
    bigNote(276, '50', 372),
    dot(270, 52, 1), ring(516, 218, 54, 32), dot(560, 176, 2), dot(404, 60, 3), dot(476, 78, 4), dot(172, 54, 5), dot(376, 306, 5), ring(526, 470, 44, 32), dot(560, 424, 2), dot(270, 304, 1), dot(476, 330, 4),
  ]),
  'drawer-stop': svg(390, [
    bubble(24, 24, 400, ['“Wait, give me that ten', 'back and I\'ll give you…”'], 50), bubble(176, 150, 400, ['“One thing at a time.', 'Let me finish this first.”'], 330, { fill: '#E6F2EC' }),
    rect(60, 290, 300, 84, '#3A3F42', { r: 8 }), rect(72, 300, 276, 64, '#565D61', { r: 5 }), rect(160, 326, 100, 10, STEEL, { r: 5 }), `<circle cx="320" cy="331" r="9" fill="${MUSTARD}"/>`, words(400, 342, 'Closed'), dot(34, 30, 1), dot(566, 156, 2), dot(60, 296, 3),
  ]),
  'checkin-slip': svg(440, [
    rect(70, 20, 460, 400, '#fff', { stroke: EDGE }), words(100, 70, 'Packing slip', { size: 32 }), words(100, 124, 'From: Harbor &amp; Pine Books', { weight: 600 }), words(100, 164, 'Order: HP-2291', { weight: 600 }), rect(100, 184, 400, 3, INK),
    [['The Lake Road', 2], ['Winter Birds', 1], ['Pie for Breakfast', 3]].map(([t, q], i) => text(100, 232 + i * 46, t, { size: 28 }) + words(488, 232 + i * 46, q, { anchor: 'end', size: 28 })), rect(100, 344, 400, 3, INK), words(100, 386, 'Total items'), words(488, 386, '6', { anchor: 'end', size: 28 }),
    rect(86, 92, 400, 86, 'none', { stroke: BRANDY, sw: 6, r: 12 }), dot(70, 134, 1), dot(62, 268, 2),
  ]),
  // The book itself, not the app: where a damaged copy and a customer's copy each go.
  'checkin-damaged': svg(320, [
    card(14, 14, 280, 292, at(74, 50, rect(0, 0, 130, 184, CLOTH, { r: 3 }) + rect(0, 0, 14, 184, PINE) + rect(32, 40, 78, 7, MUSTARD) + rect(32, 56, 78, 7, MUSTARD) + path('M130,132 L88,184 H130 Z', '#fff') + path('M130,132 L88,184 L98,150 Z', '#8FB3A3', { stroke: PINE })) + ring(182, 218, 44, 38)),
    card(306, 14, 280, 292, path('M50,120 H230 V240 H50 Z', '#C79B63', { stroke: WOOD, sw: 3 }) + path('M50,120 L30,92 H92 L110,120 M230,120 L250,92 H188 L170,120', '#D9B07A', { stroke: WOOD, sw: 3 }) + rect(66, 150, 148, 62, '#fff', { r: 4 }) + words(140, 178, 'DAMAGED', { anchor: 'middle' }) + words(140, 204, 'don\'t shelve', { anchor: 'middle', size: 24, weight: 600 })), dot(48, 48, 1), dot(340, 48, 2),
  ]),
  'checkin-hold': svg(330, [
    rect(40, 262, 520, 18, WOOD, { r: 3 }), rect(40, 22, 520, 16, WOOD, { r: 3 }), words(300, 74, 'Hold shelf', { anchor: 'middle', size: 30, fill: PINE }),
    [[86, 104, CLOTH], [420, 112, '#2F4A6B']].map(([x, y, c]) => rect(x, y, 92, 262 - y, c, { r: 3 }) + rect(x + 14, y + 24, 64, 6, MUSTARD) + rect(x + 26, y - 14, 40, 60, '#fff', { stroke: EDGE })),
    rect(236, 118, 104, 144, '#7C3B32', { r: 3 }), rect(222, 92, 132, 108, '#FFFDF6', { stroke: EDGE }), text(288, 130, 'Pat R.', { font: HAND, size: 30, anchor: 'middle', fill: '#2F4A6B' }), text(288, 162, 'Dec 31', { font: HAND, size: 26, anchor: 'middle', fill: '#2F4A6B' }), text(288, 190, '1 of 1', { font: HAND, size: 26, anchor: 'middle', fill: '#2F4A6B' }), dot(216, 176, 1), tick(370, 246),
  ]),
};
