// Run: node tools/posguide-art.js [--check]
// Draws one picture per "Guide me" step: a simplified Shopify POS screen (iPad, landscape) with the button to press
// circled in mustard. Christian, Dec 20 2026: "Can it highlight them to press?" A POS app can't draw over Shopify's own
// screens, so the guide shows this picture beside the words. Plain boxes, not a copy of Shopify's design: it shows WHERE
// on the screen, and every picture says "simplified". Output: app/posguide-art/<guide>-<step>.png (+ .svg).
// Positions follow Shopify POS on an iPad in landscape as of Dec 2026; re-check with the guides each month.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'app', 'posguide-art');
const P = require(path.join(ROOT, 'app', 'posguide-data.js'));
const W = 1024, H = 768, NAV = [['nav-home', 'Home'], ['nav-orders', 'Orders'], ['nav-products', 'Products'], ['nav-customers', 'Customers'], ['nav-more', 'More']];
const nav = () => NAV.map(([k, t], i) => ({ k, t, x: 16 + i * 200, y: 708, w: 190, h: 48, kind: 'nav' }));
const tiles = names => names.map(([k, t], i) => ({ k, t, x: 24 + (i % 3) * 200, y: 96 + Math.floor(i / 3) * 130, w: 184, h: 112, kind: 'tile' }));
const cartPanel = [{ k: 'cartbox', t: 'Cart', x: 648, y: 16, w: 360, h: 680, kind: 'panel' }, { k: 'line', t: 'Dune  ×1   $18.99', x: 664, y: 72, w: 328, h: 52 },
  { k: 'line2', t: 'Bookmark  ×1   $3.00', x: 664, y: 132, w: 328, h: 52 }, { k: 'discount', t: 'Apply discount', x: 664, y: 520, w: 160, h: 44 },
  { k: 'total', t: 'Total  $23.31', x: 664, y: 576, w: 328, h: 44, kind: 'text' }, { k: 'checkout', t: 'Checkout  $23.31', x: 664, y: 632, w: 328, h: 52, kind: 'primary' }];
const S = {
  home: [{ k: 'search', t: 'Search or scan', x: 24, y: 24, w: 600, h: 52 }, ...tiles([['tile-gift', 'Add gift card'], ['tile-discount', 'Apply discount'], ['tile-custom', 'Custom sale'],
    ['tile-order', 'Customer order'], ['tile-stock', 'Stock check'], ['tile-specials', 'Special orders'], ['tile-open', 'Ready to open?']]), ...cartPanel, ...nav()],
  cart: [{ k: 'search', t: 'Search or scan', x: 24, y: 24, w: 600, h: 52 }, ...tiles([['tile-gift', 'Add gift card'], ['tile-discount', 'Apply discount'], ['tile-custom', 'Custom sale']]), ...cartPanel, ...nav()],
  order: [{ k: 'head', t: 'Order #1050 · Dec 12', x: 24, y: 24, w: 600, h: 52, kind: 'text' }, { k: 'btn-return', t: 'Return or exchange', x: 776, y: 24, w: 232, h: 52 },
    { k: 'items', t: 'Dune  ×2   $37.98', x: 24, y: 100, w: 984, h: 56 }, { k: 'paid', t: 'Paid: card $40.07', x: 24, y: 172, w: 984, h: 56, kind: 'text' }, ...nav()],
  return: [{ k: 'head', t: 'Return items · #1050', x: 24, y: 24, w: 984, h: 52, kind: 'text' }, { k: 'item', t: 'Dune   bought 2', x: 24, y: 100, w: 800, h: 64 },
    { k: 'plus', t: '−   0   +', x: 840, y: 100, w: 168, h: 64 }, { k: 'reason', t: 'Return reason  ▾', x: 24, y: 196, w: 480, h: 52 }, { k: 'note', t: 'Note', x: 528, y: 196, w: 480, h: 52 },
    { k: 'restock', t: 'Restock at this location   ● ON', x: 24, y: 272, w: 984, h: 52 }, { k: 'options', t: 'Options: Refund to store credit', x: 24, y: 560, w: 984, h: 52 },
    { k: 'refund', t: 'Refund  $20.04', x: 24, y: 632, w: 984, h: 60, kind: 'primary' }],
  receipt: [{ k: 'head', t: 'Payment complete', x: 24, y: 24, w: 984, h: 52, kind: 'text' }, { k: 'print', t: 'Print', x: 24, y: 120, w: 300, h: 64 },
    { k: 'email', t: 'Email', x: 362, y: 120, w: 300, h: 64 }, { k: 'text', t: 'Text', x: 700, y: 120, w: 300, h: 64 }, { k: 'done', t: 'Done', x: 24, y: 632, w: 984, h: 60, kind: 'primary' }],
  pay: [{ k: 'head', t: 'Pay  $23.31', x: 24, y: 24, w: 984, h: 52, kind: 'text' }, { k: 'card', t: 'Card', x: 24, y: 120, w: 300, h: 120 }, { k: 'cash', t: 'Cash', x: 362, y: 120, w: 300, h: 120 },
    { k: 'other', t: 'Other', x: 700, y: 120, w: 300, h: 120 }, { k: 'split', t: 'Split payment', x: 24, y: 280, w: 300, h: 52 }],
  giftkind: [{ k: 'head', t: 'Add gift card', x: 24, y: 24, w: 984, h: 52, kind: 'text' }, { k: 'physical', t: 'Physical gift card', x: 24, y: 120, w: 480, h: 100 },
    { k: 'digital', t: 'Digital gift card', x: 528, y: 120, w: 480, h: 100 }, { k: 'amount', t: '$10   $25   $50   Custom', x: 24, y: 260, w: 984, h: 64 },
    { k: 'code', t: 'Enter code', x: 24, y: 360, w: 480, h: 56 }, { k: 'next', t: 'Next', x: 24, y: 632, w: 984, h: 60, kind: 'primary' }],
  discount: [{ k: 'head', t: 'Discount', x: 24, y: 24, w: 984, h: 52, kind: 'text' }, { k: 'pct', t: 'Percentage   |   Amount', x: 24, y: 120, w: 984, h: 64 },
    { k: 'value', t: 'Type the discount', x: 24, y: 210, w: 984, h: 64 }, { k: 'apply', t: 'Apply', x: 24, y: 632, w: 984, h: 60, kind: 'primary' }],
  product: [{ k: 'head', t: 'Dune · Frank Herbert', x: 24, y: 24, w: 984, h: 52, kind: 'text' }, { k: 'price', t: 'Price  $18.99', x: 24, y: 120, w: 480, h: 64, kind: 'text' },
    { k: 'stock', t: 'This location: 2 available', x: 24, y: 210, w: 480, h: 64 }, { k: 'add', t: 'Add to cart', x: 24, y: 632, w: 984, h: 60, kind: 'primary' }, ...nav()],
  ours: [{ k: 'head', t: 'Customer order (Downtown Stube)', x: 24, y: 24, w: 984, h: 52, kind: 'text' }, { k: 'field', t: 'Say it or type it   🎤', x: 24, y: 110, w: 984, h: 140 },
    { k: 'isbn', t: 'ISBN (or scan)', x: 24, y: 280, w: 984, h: 56 }, { k: 'primary', t: 'Look it up / Read it back / Save', x: 24, y: 632, w: 984, h: 60, kind: 'primary' }],
};
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function svg(scr, hi, label) {
  const els = S[scr]; if (!els) throw new Error('no screen ' + scr);
  const t = els.find(e => e.k === hi); if (!t) throw new Error('no ' + hi + ' on ' + scr);
  const box = e => {
    const fill = e.kind === 'panel' ? '#f5f1e6' : e.kind === 'primary' ? '#1f4d3a' : e.kind === 'text' ? 'none' : e.kind === 'nav' ? '#e9e4d6' : '#ffffff';
    const col = e.kind === 'primary' ? '#ffffff' : '#2b2b2b', stroke = e.kind === 'text' || e.kind === 'panel' ? 'none' : '#b9b2a0';
    const ty = e.kind === 'panel' ? e.y + 32 : e.y + e.h / 2 + 7;
    return `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="2"/>` +
      `<text x="${e.x + (e.kind === 'tile' ? e.w / 2 : 16)}" y="${e.kind === 'tile' ? e.y + e.h / 2 + 7 : ty}" font-size="${e.kind === 'tile' ? 20 : 22}" fill="${col}" ${e.kind === 'tile' ? 'text-anchor="middle"' : ''} font-weight="${e.kind === 'primary' || e.kind === 'panel' ? 700 : 400}">${esc(e.t)}</text>`;
  };
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2, rx = Math.min(t.w / 2 + 14, cx - 6, W - cx - 6), ry = Math.min(t.h / 2 + 14, cy - 6, H - cy - 6);
  // dim everything except the button, then the label just outside the ring, on the side with more room
  const below = cy < H / 2, ly = below ? cy + ry + 44 : cy - ry - 22, lx = Math.min(Math.max(cx, 130), W - 130);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 48}" width="${W}" height="${H + 48}" font-family="Helvetica, Arial, sans-serif">
<defs><mask id="m"><rect width="${W}" height="${H}" fill="#fff"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000"/></mask></defs>
<rect width="${W}" height="${H + 48}" fill="#fbf9f3"/><rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="20" fill="#fdfcf8" stroke="#8a8270" stroke-width="4"/>
${els.map(box).join('\n')}
<rect width="${W}" height="${H}" fill="#1f1f1f" fill-opacity="0.45" mask="url(#m)"/>
<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#d9a21b" stroke-width="8"/>
<rect x="${lx - 110}" y="${ly - 30}" width="220" height="44" rx="22" fill="#d9a21b" stroke="#1f1f1f" stroke-width="2"/><text x="${lx}" y="${ly}" font-size="24" font-weight="700" text-anchor="middle" fill="#1f1f1f">${esc(label || 'Tap here')}</text>
<text x="16" y="${H + 32}" font-size="18" fill="#6b6455">Simplified picture of Shopify POS. Your screen may look a little different.</text></svg>`;
}
const jobs = [];
P.GUIDES.forEach(g => g.steps.forEach(s => { if (s.spot) jobs.push({ file: g.id + '-' + s.id, svg: svg(s.spot[0], s.spot[1], s.spot[2]) }); }));
if (process.argv.includes('--check')) {
  const miss = jobs.filter(j => !fs.existsSync(path.join(OUT, j.file + '.png')) || fs.readFileSync(path.join(OUT, j.file + '.svg'), 'utf8') !== j.svg);
  if (miss.length) { console.error('posguide-art out of date: ' + miss.map(m => m.file).join(', ') + '. Run node tools/posguide-art.js'); process.exit(1); }
  console.log(jobs.length + ' guide pictures up to date'); process.exit(0);
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = require('playwright');
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 800, height: 638 } });
  for (const j of jobs) {
    fs.writeFileSync(path.join(OUT, j.file + '.svg'), j.svg);
    await pg.setContent('<html><body style="margin:0">' + j.svg.replace(/width="1024" height="816"/, 'width="800" height="638"') + '</body></html>');
    await pg.screenshot({ path: path.join(OUT, j.file + '.png'), clip: { x: 0, y: 0, width: 800, height: 638 } });
  }
  await b.close(); console.log('drew', jobs.length, 'pictures in app/posguide-art/');
})();
