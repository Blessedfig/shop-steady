// Shared parts for the lesson step drawings: colors, words, numbered dots, ticks and crosses. See ../draw-step-pics.mjs.
export const PINE = '#1B4332', BRANDY = '#A8461A', MUSTARD = '#F2C14E', INK = '#2A2620', PAPER = '#FBF6E9', EDGE = '#B9AB8C', DESK = '#E9EFE9', CLOTH = '#3F6B57';
export const SERIF = "Georgia,'Times New Roman',serif", SANS = "'Work Sans','Segoe UI',Helvetica,Arial,sans-serif", HAND = "'Bradley Hand','Segoe Print','Comic Sans MS',cursive";

// ---------- small parts ----------
export const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-family="${o.font || SERIF}" font-size="${o.size || 26}" font-weight="${o.weight || 400}" fill="${o.fill || INK}" text-anchor="${o.anchor || 'start'}"${o.italic ? ' font-style="italic"' : ''}${o.extra || ''}>${s}</text>`;
export const rect = (x, y, w, h, fill, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r || 0}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 2}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.extra || ''}/>`;
export const path = (d, fill, o = {}) => `<path d="${d}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 2}" stroke-linejoin="round" stroke-linecap="round"` : ''}${o.extra || ''}/>`;
export const lines = (x, y, w, n, gap = 18, color = '#CFC4A8') => Array.from({ length: n }, (_, i) => rect(x, y + i * gap, i === n - 1 ? w * 0.6 : w, 5, color, { r: 2 })).join('');
// A numbered dot: the same number starts a line in the key under the picture.
export const dot = (x, y, n) => `<circle cx="${x}" cy="${y}" r="21" fill="${BRANDY}" stroke="#fff" stroke-width="4"/>` + text(x, y + 10, n, { font: SANS, size: 28, weight: 800, fill: '#fff', anchor: 'middle' });
export const ring = (x, y, rx, ry = rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${BRANDY}" stroke-width="5"/>`;
export const tick = (x, y) => `<circle cx="${x}" cy="${y}" r="22" fill="#276B4E" stroke="#fff" stroke-width="4"/>` + path(`M${x - 10},${y} l7,8 l13,-15`, 'none', { stroke: '#fff', sw: 5 });
export const cross = (x, y) => `<circle cx="${x}" cy="${y}" r="22" fill="#B3261E" stroke="#fff" stroke-width="4"/>` + path(`M${x - 8},${y - 8} l16,16 M${x + 8},${y - 8} l-16,16`, 'none', { stroke: '#fff', sw: 5 });
// Each digit is placed by hand, so the ring sits on the right number in any font.
export const numberLine = (x, y, digits, low, step = 33) => digits.map((d, i) => text(x + i * step, y, d, { size: 27, anchor: 'middle', weight: d === low ? 700 : 400 }) + (d === low ? ring(x + i * step, y - 9, 16, 21) : '')).join('');
export const svg = (h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 ${h}" width="600" height="${h}">\n${rect(0, 0, 600, h, DESK, { r: 18 })}\n${body.flat(9).filter(Boolean).join('\n')}\n</svg>\n`;

// ---------- tools and rooms, used by the cleaning and counter lessons ----------
export const at = (x, y, inner, turn = 0) => `<g transform="translate(${x},${y})${turn ? ` rotate(${turn})` : ''}">${inner}</g>`;
export const FLOOR = '#EFE3C8', WALL = '#DDE7DF', WOOD = '#8A6238', WATER = '#8FC3D9', DUST = '#9C9386', STEEL = '#8A8F92';
export const card = (x, y, w, h, inner = '') => at(x, y, rect(0, 0, w, h, '#fff', { r: 12 }) + inner);
export const words = (x, y, s, o = {}) => text(x, y, s, { font: SANS, weight: 700, ...o });
// An arrow drawn as a line with a head, so it needs no markers.
export const arrow = (x1, y1, x2, y2, color = BRANDY, sw = 7) => {
  const a = Math.atan2(y2 - y1, x2 - x1), p = (d, t) => `${(x2 + d * Math.cos(a + t)).toFixed(1)},${(y2 + d * Math.sin(a + t)).toFixed(1)}`;
  return path(`M${x1},${y1} L${x2},${y2} M${p(20, 2.6)} L${x2},${y2} L${p(20, -2.6)}`, 'none', { stroke: color, sw });
};
// Origin = the middle of the bristles, on the floor.
export const broom = (x, y, turn = 0, len = 190) => at(x, y, rect(-5, -len, 10, len - 44, WOOD, { r: 4 }) + path('M-26,-48 H26 L38,0 H-38 Z', MUSTARD, { stroke: '#B98A1F' }) + path('M-18,-40 L-26,-3 M-6,-40 L-9,-3 M6,-40 L9,-3 M18,-40 L26,-3', 'none', { stroke: '#B98A1F', sw: 3 }) + rect(-28, -54, 56, 12, '#7C3B32', { r: 3 }), turn);
export const mop = (x, y, turn = 0, wet = false, len = 200) => at(x, y, rect(-5, -len, 10, len - 50, WOOD, { r: 4 }) + rect(-20, -58, 40, 14, STEEL, { r: 3 }) + [-28, -18, -8, 2, 12, 22].map(i => path(`M${i * 0.6},-46 Q${i - 4},-22 ${i * 1.3},0`, 'none', { stroke: wet ? '#9DB8C0' : '#D8D2C2', sw: 12 })).join('') + path('M-26,-12 q26,14 56,0', 'none', { stroke: '#B8B09A', sw: 3 }), turn);
export const drop = (x, y, s = 1) => at(x, y, `<path d="M0,${-14 * s} C${9 * s},0 ${8 * s},${10 * s} 0,${10 * s} C${-8 * s},${10 * s} ${-9 * s},0 0,${-14 * s} Z" fill="#5BA3C4"/>`);
export const puff = (x, y, r = 16) => [[0, 0, 1], [r * 0.9, -r * 0.3, 0.7], [-r * 0.9, r * 0.1, 0.7], [r * 0.3, -r * 0.9, 0.6]].map(([dx, dy, k]) => `<circle cx="${x + dx}" cy="${y + dy}" r="${(r * k).toFixed(1)}" fill="${DUST}" opacity=".45"/>`).join('');
export const specks = pts => pts.map(([x, y, r = 4]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${DUST}"/>`).join('');
export const bucket = (x, y, water = WATER) => at(x, y, path('M-62,-78 q62,-70 124,0', 'none', { stroke: STEEL, sw: 5 }) + path('M-66,-80 H66 L52,0 H-52 Z', '#C9502E') + `<ellipse cx="0" cy="-80" rx="66" ry="17" fill="#A8401F"/><ellipse cx="0" cy="-77" rx="57" ry="12" fill="${water}"/>`);
export const sign = (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})">${path('M-56,0 L-42,-130 H42 L56,0 Z', '#F5C518', { stroke: '#8A6D00', sw: 4 })}${text(0, -92, 'WET', { font: SANS, size: 25, weight: 800, anchor: 'middle' })}${text(0, -62, 'FLOOR', { font: SANS, size: 23, weight: 800, anchor: 'middle' })}${path('M-10,-26 l10,-20 l10,20 Z', INK)}</g>`;
export const bottle = (x, y, flip = false, color = '#5BA3C4') => `<g transform="translate(${x},${y}) scale(${flip ? -1 : 1},1)">${path('M-28,0 V-74 q0,-18 16,-24 V-112 H12 V-98 q16,6 16,24 V0 Z', color, { stroke: '#2F6E8C' })}${rect(-20, -66, 40, 44, '#fff', { r: 4 })}${path('M-16,-112 H14 L40,-132 V-146 H-10 Z', '#C9502E')}${path('M30,-130 q8,10 2,22', 'none', { stroke: '#C9502E', sw: 6 })}</g>`;
export const mist = (x, y, dir = 1, n = 16) => Array.from({ length: n }, (_, k) => { const d = 14 + (k * 53) % 78, a = ((k * 37) % 40 - 20) / 57; return `<circle cx="${(x + dir * d * Math.cos(a)).toFixed(1)}" cy="${(y + d * Math.sin(a)).toFixed(1)}" r="${2 + (k % 3)}" fill="#5BA3C4"/>`; }).join('');
export const cloth = (x, y, color = '#F2C14E', turn = 0, s = 1) => `<g transform="translate(${x},${y}) rotate(${turn}) scale(${s})">${path('M-42,-28 q20,-10 42,-2 q22,-8 42,2 l-4,54 q-20,8 -40,0 q-20,8 -38,0 Z', color, { stroke: 'rgba(0,0,0,.25)' })}${path('M-30,-10 q30,10 60,0', 'none', { stroke: 'rgba(0,0,0,.2)', sw: 3 })}</g>`;
// A room from above. The door is a gap at the bottom, right of the middle.
export const room = (inner, h = 330) => rect(30, 22, 540, h - 44, FLOOR, { stroke: PINE, sw: 10 }) + rect(400, h - 30, 90, 16, DESK) + rect(400, h - 27, 90, 8, '#C9832E') + words(445, h - 40, 'door', { anchor: 'middle', size: 26 }) + inner;
// Two cards side by side: the right way with a tick, the wrong way with a cross.
export const yesNo = (yes, no, h = 300) => svg(h, [card(14, 14, 280, h - 28, yes + tick(246, 34)), card(306, 14, 280, h - 28, no + cross(246, 34)), dot(48, 48, 1), dot(340, 48, 2)]);
export const bubble = (x, y, w, rows, tail = 60, o = {}) => { const h = 26 + rows.length * 34; return rect(x, y, w, h, o.fill || '#fff', { r: 18, stroke: PINE, sw: 3 }) + path(`M${x + tail},${y + h - 2} l4,26 l26,-26 Z`, o.fill || '#fff', { stroke: PINE, sw: 3 }) + rect(x + tail + 1, y + h - 6, 28, 5, o.fill || '#fff') + rows.map((r, i) => text(x + w / 2, y + 40 + i * 34, r, { font: SANS, size: 27, weight: 600, anchor: 'middle' })).join(''); };

// ---------- people, papers and words, used by the safety and customer lessons ----------
export const mid = (x, y, s, o = {}) => words(x, y, s, { anchor: 'middle', ...o });
const SKIN = '#C99B77';
// Seen from above: shoulders, head, and a small nose that shows which way they face (0 = up the page, turning clockwise).
export const top = (x, y, turn = 0, color = '#2F4A6B') => at(x, y, `<ellipse cx="0" cy="4" rx="32" ry="15" fill="${color}"/><path d="M-6,-13 L0,-24 L6,-13 Z" fill="${SKIN}"/><circle cx="0" cy="0" r="16" fill="${SKIN}" stroke="#7A5530" stroke-width="2"/>`, turn);
// Seen from the front. mood: 1 smile, 0 calm, -1 upset. brows lifts the eyebrows; lean tips the head.
export const face = (x, y, o = {}) => { const { r = 56, mood = 1, color = '#2F4A6B', brows = 0, lean = 0, look = 0 } = o; return path(`M${x - r * 1.5},${y + r * 2.1} q0,${-r * 1.05} ${r * 1.5},${-r * 1.05} q${r * 1.5},0 ${r * 1.5},${r * 1.05} Z`, color) + rect(x - r * 0.22, y + r * 0.75, r * 0.44, r * 0.4, SKIN) + at(x, y, `<circle cx="0" cy="0" r="${r}" fill="${SKIN}"/>` + path(`M${-r},${-r * 0.1} q${r * 0.1},${-r} ${r},${-r} q${r * 0.9},0 ${r},${r} q${-r * 0.5},${-r * 0.5} ${-r},${-r * 0.5} q${-r * 0.5},0 ${-r},${r * 0.5} Z`, '#5B3B22') + [-1, 1].map(d => `<circle cx="${d * r * 0.36 + look * r * 0.1}" cy="${r * 0.02}" r="${r * 0.08}" fill="${INK}"/>` + path(`M${d * r * 0.36 - r * 0.15},${-r * 0.2 - brows * r * 0.14 + (mood < 0 ? -d * r * -0.07 : 0)} l${r * 0.3},${mood < 0 ? d * -r * 0.14 : 0}`, 'none', { stroke: INK, sw: r * 0.07 })).join('') + path(mood > 0 ? `M${-r * 0.36},${r * 0.36} q${r * 0.36},${r * 0.38} ${r * 0.72},0` : mood < 0 ? `M${-r * 0.3},${r * 0.55} q${r * 0.3},${-r * 0.3} ${r * 0.6},0` : `M${-r * 0.24},${r * 0.45} h${r * 0.48}`, 'none', { stroke: INK, sw: r * 0.08 }), lean); };
// Speech with its dot: rows of words, w wide. The tail sits `tail` in from the left.
export const say = (x, y, w, rows, n, o = {}) => bubble(x, y, w, rows, o.tail ?? 60, o) + (n ? dot(x + 10, y + 6, n) : '');
// A filled-in form or note: a printed title, then [label, handwriting] rows.
export const form = (x, y, w, title, rows, o = {}) => rect(x, y, w, 62 + rows.length * 46, '#FFFDF6', { stroke: EDGE }) + words(x + 22, y + 42, title, { size: 29, fill: PINE }) + rows.map(([a, b], i) => words(x + 22, y + 88 + i * 46, a, { weight: 600 }) + text(x + (o.at || 170), y + 88 + i * 46, b, { font: HAND, size: 29, fill: '#2F4A6B' })).join('');
export const phoneSays = (x, y, a, b, w = 136) => rect(x, y, w, 190, INK, { r: 16 }) + rect(x + 7, y + 16, w - 14, 156, '#fff', { r: 6 }) + mid(x + w / 2, y + 86, a, { size: 25 }) + (b ? mid(x + w / 2, y + 120, b, { size: 25 }) : '');
export const shelfTop = (x, y, w, h) => rect(x, y, w, h, WOOD, { r: 3 });

// ---------- papers, dates and accounts, used by the money and store-running lessons ----------
export const NAVY = '#2F4A6B', SHEET = '#FFFDF6';
export const val = (x, y, s, o = {}) => words(x, y, s, { anchor: 'end', ...o });
// One filled paper. Rows: [label, value, dot number, 'total' | 'hand' | 'box' | 'no'].
export const paper = (x, y, w, title, rows, o = {}) => {
  const gap = o.gap || 50;
  return rect(x, y, w, 72 + rows.length * gap, SHEET, { stroke: EDGE }) + words(x + 26, y + 44, title, { size: o.size || 29, fill: PINE }) + rows.map(([a, b, n, kind], i) => {
    const ty = y + 92 + i * gap;
    return (kind === 'box' ? rect(x + 12, ty - 33, w - 24, 46, '#FFF1C9', { r: 6, stroke: BRANDY, sw: 4 }) : '') + (kind === 'total' ? rect(x + 26, ty - 36, w - 52, 3, INK) : '') +
      words(x + 26, ty, a, { weight: kind === 'total' || kind === 'box' ? 800 : 500 }) +
      (kind === 'hand' ? text(x + w - 26, ty, b, { font: HAND, size: 28, fill: NAVY, anchor: 'end' }) : val(x + w - 26, ty, b, kind === 'no' ? { fill: '#B3261E' } : {})) + (n ? dot(x, ty - 9, n) : '');
  }).join('');
};
export const sheet = (title, rows, o = {}) => svg(72 + rows.length * (o.gap || 50) + 40 + (o.more || 0), [paper(32, 20, 540, title, rows, o), o.extra]);
// A tear-off calendar page.
export const day = (x, y, month, d, note = '', o = {}) => rect(x - 62, y, 124, 124, '#fff', { r: 10, stroke: EDGE }) + path(`M${x - 62},${y + 40} V${y + 10} q0,-10 10,-10 H${x + 52} q10,0 10,10 V${y + 40} Z`, o.color || BRANDY) + mid(x, y + 30, month, { size: 25, fill: '#fff' }) + mid(x, y + 103, d, { size: 54, weight: 800 }) + (note ? [note].flat().map((s, i) => mid(x, y + 160 + i * 31, s, { weight: 600, size: 25 })).join('') : '');
// A bank account or place money sits.
export const acct = (x, y, w, name, rows, color = PINE, h = 60 + rows.length * 36) => rect(x, y, w, h, '#fff', { r: 12, stroke: color, sw: 4 }) + rect(x, y, w, 46, color, { r: 10 }) + mid(x + w / 2, y + 32, name, { size: 25, fill: '#fff' }) + rows.map((r, i) => mid(x + w / 2, y + 80 + i * 36, r, { size: 25, weight: 600 })).join('');
export const pen = (x, y, s, size = 34, o = {}) => text(x, y, s, { font: HAND, size, fill: NAVY, ...o });
export const talk = (...b) => { let y = 20; const out = b.map(([rows, n], i) => { const s = say(26, y, 548, rows, n, { tail: i % 2 ? 420 : 60 }); y += 26 + rows.length * 34 + 42; return s; }); return svg(y - 4, out); };

// ---------- lists, bars and checklists, used by the talking, lending and plan lessons ----------
export const RED = '#B3261E', S25 = { size: 25, weight: 600 };
// Two lists side by side. marks: true puts a tick and a cross on them.
export const cols = (a, b, marks = true, h = 92 + (Math.max(a.length, b.length) - 1) * 46) => svg(h + 14, [[a, b].map((c, i) => card(14 + i * 292, 14, 280, h - 14, words(66, 44, c[0], { size: 25, fill: marks && i ? RED : PINE }) + c.slice(1).map((s, k) => words(24, 98 + k * 46, s, S25)).join(''))), marks ? tick(262, 48) + cross(554, 48) : '', dot(48, 48, 1), dot(340, 48, 2)]);
// Rows of bars: [label, share of the width 0 to 1, what it says, dot, color]
export const bars = (title, rows, more = '', extra = 0) => svg(64 + rows.length * 84 + extra, [words(40, 48, title, { fill: PINE }), rows.map(([a, w, b, n, c], i) => words(60, 92 + i * 84, a, S25) + rect(60, 104 + i * 84, w * 340, 32, c || CLOTH, { r: 5 }) + words(74 + w * 340, 129 + i * 84, b, S25) + (n ? dot(34, 118 + i * 84, n) : '')), more]);
// A checklist: [words, ticked, dot]
export const checks = (title, rows) => svg(92 + rows.length * 48, [rect(32, 18, 536, 56 + rows.length * 48, SHEET, { stroke: EDGE }), words(58, 58, title, { size: 27, fill: PINE }), rows.map(([t, on, n], i) => rect(58, 82 + i * 48, 28, 28, '#fff', { r: 5, stroke: INK, sw: 3 }) + (on ? path(`M63,${95 + i * 48} l7,8 l12,-16`, 'none', { stroke: '#276B4E', sw: 5 }) : '') + words(104, 105 + i * 48, t, S25) + (n ? dot(30, 96 + i * 48, n) : ''))]);
// Three small cards: [title, line, line]
export const three = rows => svg(196, rows.map((c, i) => card(14 + i * 196, 14, 180, 168, mid(90, 70, c[0], { fill: PINE }) + mid(90, 112, c[1], S25) + mid(90, 144, c[2], S25)) + dot(34 + i * 196, 32, i + 1)));

