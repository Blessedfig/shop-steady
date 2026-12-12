// Round 3 icon designs (Dec 9): bolder, picture-book feel, built to read at taskbar size.
const { C } = require('./designs.js');
const FONT = "font-family:'Shrikhand'";
const wrap = (bg, art, safe, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs>${defs}${GRAIN}</defs>${bg}${safe ? `<g transform="translate(256 256) scale(0.8) translate(-256 -256)">${art}</g>` : art}<rect width="512" height="512" filter="url(#grain)" opacity=".07" style="mix-blend-mode:multiply"/></svg>`;
// A soft paper grain over everything so the flat shapes feel painted, not digital.
const GRAIN = `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .2  0 0 0 0 .1  0 0 0 1.4 -.35"/></filter>`;
const night = `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1F4D39"/><stop offset="1" stop-color="#0F271D"/></linearGradient>`;
const BG = `<rect width="512" height="512" fill="url(#bg)"/>`;

function scallops(x0, x1, y, n, colors) {
  const w = (x1 - x0) / n; let s = '';
  for (let i = 0; i < n; i++) s += `<path d="M${x0 + i * w} ${y} a${w / 2} ${w / 2.2} 0 0 0 ${w} 0 Z" fill="${colors[i % colors.length]}"/>`;
  return s;
}
function stripes(x0, x1, y0, y1, n, colors) {
  const w = (x1 - x0) / n; let s = '';
  for (let i = 0; i < n; i++) s += `<rect x="${x0 + i * w}" y="${y0}" width="${w + .5}" height="${y1 - y0}" fill="${colors[i % colors.length]}"/>`;
  return s;
}

const designs = {
  // I: the shop at night, awning out, window lit, the shop cat watching the street
  litWindow(safe) {
    const defs = night + `<radialGradient id="glow" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#FFE9A6"/><stop offset=".7" stop-color="${C.mustard}"/><stop offset="1" stop-color="#D99A2B"/></radialGradient>
      <radialGradient id="halo" cx="50%" cy="60%" r="50%"><stop offset="0" stop-color="${C.mustard}" stop-opacity=".35"/><stop offset="1" stop-color="${C.mustard}" stop-opacity="0"/></radialGradient>`;
    const spines = [['#7A2E12', 34, 96], [C.cream, 26, 84], [C.pine, 30, 100], ['#C2582A', 24, 78], ['#5B7A3A', 32, 92], [C.cream, 22, 70], ['#7A2E12', 30, 98]];
    let x = 142, books = '';
    for (const [c, w, h] of spines) { books += `<rect x="${x}" y="${352 - h}" width="${w}" height="${h}" rx="3" fill="${c}"/>`; x += w + 4; }
    const art = `<g transform="translate(256 290) scale(1.12) translate(-256 -290)">
      <ellipse cx="256" cy="320" rx="240" ry="200" fill="url(#halo)"/>
      <rect x="70" y="150" width="372" height="320" rx="10" fill="#8C3712"/>
      <rect x="96" y="214" width="320" height="200" rx="8" fill="#3A1A0B"/>
      <rect x="110" y="226" width="292" height="176" rx="4" fill="url(#glow)"/>
      ${books}
      <rect x="110" y="352" width="292" height="12" fill="#6E2A0D"/>
      <g fill="#14261D">
        <ellipse cx="356" cy="336" rx="26" ry="22"/>
        <circle cx="356" cy="306" r="17"/>
        <path d="M342 296 l-2 -18 l12 10 Z M370 296 l2 -18 l-12 10 Z"/>
        <path d="M380 344 q30 -2 22 -34" stroke="#14261D" stroke-width="7" fill="none" stroke-linecap="round"/>
      </g>
      <rect x="252" y="226" width="8" height="176" fill="#3A1A0B" opacity=".55"/>
      ${stripes(54, 458, 112, 168, 8, [C.cream, C.brandy])}
      ${scallops(54, 458, 168, 8, [C.cream, C.brandy])}
      <rect x="48" y="104" width="416" height="14" rx="7" fill="#6E2A0D"/>
      <rect x="70" y="430" width="372" height="40" fill="#6E2A0D"/></g>`;
    return wrap(BG, art, safe, defs);
  },
  // J: striped awning over a giant script S, the boldest at tiny sizes
  awningS(safe) {
    const defs = `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#245A42"/><stop offset="1" stop-color="#143528"/></linearGradient>`;
    const art = `
      <text x="262" y="452" text-anchor="middle" font-size="300" style="${FONT}" fill="#0B1F16" opacity=".5">S</text>
      <text x="256" y="440" text-anchor="middle" font-size="300" style="${FONT}" fill="${C.mustard}">S</text>`;
    const top = `${stripes(0, 512, 0, 130, 8, [C.brandy, C.cream])}${scallops(0, 512, 130, 8, [C.brandy, C.cream])}
      <rect y="0" width="512" height="18" fill="#6E2A0D"/>`;
    return wrap(`<rect width="512" height="512" fill="url(#bg)"/>${top}`, art, safe, defs);
  },
  // K: the shop cat asleep on a stack of books under the reading lamp
  shopCat(safe) {
    const defs = night;
    const art = `
      <circle cx="256" cy="236" r="168" fill="${C.mustard}" opacity=".95"/>
      <circle cx="256" cy="236" r="168" fill="none" stroke="#FFE9A6" stroke-width="10" opacity=".6"/>
      <rect x="96" y="388" width="320" height="56" rx="8" fill="${C.brandy}"/><rect x="96" y="408" width="320" height="8" fill="${C.mustard}" opacity=".8"/>
      <rect x="118" y="336" width="284" height="54" rx="8" fill="${C.cream}"/><rect x="380" y="342" width="16" height="42" rx="3" fill="#E6D8B8"/>
      <rect x="108" y="290" width="300" height="48" rx="8" fill="#5B7A3A"/><rect x="108" y="306" width="300" height="7" fill="${C.cream}" opacity=".7"/>
      <g fill="#14261D">
        <path d="M150 292 Q150 206 250 206 Q350 206 352 292 Z"/>
        <circle cx="338" cy="244" r="50"/>
        <path d="M300 214 l6 -46 l30 34 Z M352 204 l28 -38 l6 46 Z"/>
        <path d="M156 288 q-40 4 -40 -26 q0 -22 26 -24" stroke="#14261D" stroke-width="18" fill="none" stroke-linecap="round"/>
      </g>
      <g stroke="${C.mustard}" stroke-width="6" fill="none" stroke-linecap="round">
        <path d="M314 248 q10 8 20 0"/><path d="M346 248 q10 8 20 0"/>
      </g>`;
    return wrap(BG, art, safe, defs);
  },
  // L: a neon S in the front window, glowing against the brick
  neonS(safe) {
    const defs = `<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A2410"/><stop offset="1" stop-color="#2E1208"/></linearGradient>
      <filter id="neon" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="10" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    let brick = '';
    for (let r = 0; r < 12; r++) for (let c = -1; c < 6; c++) brick += `<rect x="${c * 96 + (r % 2) * 48 + 3}" y="${r * 44 + 3}" width="90" height="38" rx="4"/>`;
    const bg = `<rect width="512" height="512" fill="url(#bg)"/><g fill="#7A3416" opacity=".55">${brick}</g><rect width="512" height="512" fill="#120804" opacity=".35"/>`;
    const art = `
      <circle cx="256" cy="256" r="190" fill="none" stroke="${C.cream}" stroke-width="16" filter="url(#neon)" opacity=".95"/>
      <circle cx="256" cy="256" r="190" fill="none" stroke="#FFFFFF" stroke-width="5" opacity=".8"/>
      <text x="256" y="352" text-anchor="middle" font-size="270" style="${FONT}" fill="none" stroke="${C.mustard}" stroke-width="22" stroke-linejoin="round" filter="url(#neon)">S</text>
      <text x="256" y="352" text-anchor="middle" font-size="270" style="${FONT}" fill="none" stroke="#FFF3C4" stroke-width="7" stroke-linejoin="round">S</text>`;
    return wrap(bg, art, safe, defs);
  },
};
module.exports = { designs, C };
