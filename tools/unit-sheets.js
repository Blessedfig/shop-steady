// Printable unit sheets from a unit-sheets file and the shared data (app/upkeep-data.js + app/rental-data.js), so the paper
// copy and the app never disagree. For each unit: About this unit, its own turnover checklist (standard steps + the ones
// the rules and its features add), what it keeps on hand, and its deep-clean schedule. Then "What the rules ask".
// Run: node tools/unit-sheets.js <unit-sheets.json> <out.html>
const fs = require('fs'), path = require('path'), vm = require('vm');
const [inFile, out = 'unit-sheets.html'] = process.argv.slice(2);
if (!inFile){ console.error('usage: node tools/unit-sheets.js <unit-sheets.json> <out.html>'); process.exit(1); }
const ctx = {window:{}}; vm.createContext(ctx);
['upkeep-data.js', 'rental-data.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8'), ctx));
const U = ctx.window.SSUpkeepData, R = ctx.window.SSRentalData;
const data = JSON.parse(fs.readFileSync(inFile, 'utf8')), units = (data.units || data).map(R.clean).filter(Boolean);
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const time = t => { const m = String(t || '').match(/^(\d{1,2}):(\d{2})$/); if (!m) return t || ''; const H = +m[1]; return ((H + 11) % 12 + 1) + (m[2] === '00' ? '' : ':' + m[2]) + (H < 12 ? ' AM' : ' PM'); };
const SRC = k => R.SRC[k] || U.SRC[k];
const badge = l => l === 'law' ? '<span class="b law">⚖️ law</span>' : l === 'platform' ? '<span class="b plat">🏠 Airbnb/Vrbo</span>' : '';
const FACTS = [['entry', 'Getting in'], ['keys', 'Keys and door codes'], ['supplies', 'Supplies and spare linens'], ['laundry', 'Laundry'], ['trash', 'Trash and recycling'], ['parking', 'Parking'], ['wifi', 'Wi-Fi details']];
const ASK = '<span class="ask">not written down yet</span>';

function sheet(u){
  const beds = Object.entries(u.beds.reduce((c, b) => (c[b] = (c[b] || 0) + 1, c), {})).map(([b, n]) => (n > 1 ? n + ' ' : '') + R.BEDS[b] + (n > 1 ? 's' : '')).join(', ');
  const facts = [['Status', R.STATUS[u.status]], ['Sleeps', u.sleeps], ['Beds', beds], ['Bedrooms', u.bedrooms], ['Bathrooms', u.baths], ['Check-in', time(u.checkin)], ['Check-out', time(u.checkout)]]
    .concat(FACTS.map(([k, t]) => [t, u[k] || ASK]));
  const feats = u.feat.map(f => R.FEATURES.find(x => x.id === f)).filter(Boolean).map(F => `<span class="chip">${F.ic} ${esc(F.t)}</span>`).join(' ');
  let n = 0; const all = R.steps(U.TURNOVER, u);
  const rooms = Object.entries(U.TURN_ROOMS).map(([k, [ic, name]]) => { const steps = all.filter(s => s.room === k && s.id !== 'low'); if (!steps.length) return '';
    return `<h3>${ic} ${esc(name)}</h3><ol start="${n + 1}">` + steps.map(s => { n++; return `<li><span class="box"></span><b>${esc(s.t)}</b> ${badge(s.level)}<small>Why: ${esc(s.why)}</small></li>`; }).join('') + '</ol>'; }).join('');
  const chips = [...new Set(U.SUPPLIES.kit.concat(U.SUPPLIES.guest, R.chipsFor(u)))].map(i => `<span class="chip"><span class="box"></span>${esc(i)}</span>`).join(' ');
  const par = R.par(u), parRows = Object.entries(R.PAR_GROUPS).map(([g, t]) => { const rs = par.filter(r => r.group === g); return rs.length ? `<tr class="grp"><th colspan="4">${esc(t)}</th></tr>` +
    rs.map(r => `<tr><td>${esc(r.item)}</td><td><b>${esc(r.n)}</b></td><td class="have"></td><td><small>${esc(r.why)}</small></td></tr>`).join('') : ''; }).join('');
  const deep = R.deepFor(u).map(t => `<tr><td>${esc(t.t)} ${badge(t.level)}</td><td>${esc(U.everyLabel(t.every))}${t.season ? ' (' + esc(U.seasonLabel(t.season)) + ')' : ''}</td><td>${esc({staff:'Cleaner', lead:'Lead', manager:'Manager', owner:'Owner', pro:'Book a pro'}[t.who])}</td><td class="have"></td></tr>`).join('');
  const plans = u.plans.length ? '<ul>' + u.plans.map(p => `<li><span class="chip ${p.st}">${esc(R.PLAN[p.st])}</span> ${esc(p.t)}${p.when ? ' <small>· ' + esc(p.when) + '</small>' : ''}</li>`).join('') + '</ul>' : '<p>' + ASK + '</p>';
  return `<article>
<header><h1>${esc(u.name)}</h1><p>${esc(u.about)}</p></header>
<section class="cols"><div><h2>The basics</h2><table class="facts">${facts.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${b === ASK ? b : esc(b)}</td></tr>`).join('')}</table>
<p>${feats}</p></div>
<div>${u.rooms.length ? '<h2>Rooms</h2><ul>' + u.rooms.map(r => `<li>${esc(r)}</li>`).join('') + '</ul>' : ''}
<h2>House rules guests agreed to</h2>${u.rules.length ? '<ul>' + u.rules.map(r => `<li>${esc(r)}</li>`).join('') + '</ul>' : '<p>' + ASK + '</p>'}
<p><small>See one broken (smoking, a pet, a party)? Photo it and tell the owner. Don't confront the guest.</small></p></div></section>
<h2>Things to know</h2>${u.quirks.length ? '<ul>' + u.quirks.map(q => `<li>${esc(q)}</li>`).join('') + '</ul>' : '<p>' + ASK + '</p>'}
<h2>What we're doing with it</h2>${plans}
<div class="page"></div>
<h2>Turnover checklist: ${esc(u.name)}</h2>
<p class="meta">Date ________ &nbsp; Cleaner ____________ &nbsp; Start ______ &nbsp; Finish ______ &nbsp; Next guest arrives ${esc(time(u.checkin)) || '______'}</p>
${rooms}
<h3>Before you leave: anything low or out?</h3><p class="chips">${chips}</p>
<p>Anything broken, stained, missing or left behind: ______________________________________________</p>
<div class="page"></div>
<h2>What it keeps on hand</h2><p><small>From its beds, baths and how many it sleeps. Linens: 3 sets per bed (one on, one in the wash, one spare). Tick "have" when you count.</small></p>
<table class="t"><thead><tr><th>Item</th><th>Keep</th><th>Have</th><th>Why</th></tr></thead><tbody>${parRows}</tbody></table>
<h2>Deep clean and seasons</h2><p><small>Write the date in the last column each time it's done.</small></p>
<table class="t"><thead><tr><th>Job</th><th>How often</th><th>Who</th><th>Last done</th></tr></thead><tbody>${deep}</tbody></table>
</article>`;
}
const rules = ['law', 'platform', 'best'].map(l => { const rs = R.rulesFor('WI').filter(r => r.level === l);
  return `<h2>${R.LEVELS[l][0]} ${esc(R.LEVELS[l][1])}</h2><p><small>${esc(R.LEVELS[l][2])}</small></p><ul class="rules">` + rs.map(r => `<li><b>${esc(r.t)}</b><br>${esc(r.means)}<br><small>${r.src.map(SRC).filter(Boolean).map(s => esc(s[1])).join('; ')}</small></li>`).join('') + '</ul>'; }).join('');
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Unit sheets</title><style>
:root{--pine:#1d4433;--mustard:#f2c14e;--brandy:#b5512a;--cream:#f7f1e3;--line:#d9d2c2;--muted:#5d665f}
*{box-sizing:border-box}body{margin:0;font:13px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2a24;background:#fff}
article,.rulespage{max-width:780px;margin:0 auto;padding:0 18px 24px;page-break-after:always}
header{background:var(--pine);color:#fff;padding:14px 18px;margin:0 -18px 10px;border-bottom:4px solid var(--mustard)}
header h1{margin:0;font:600 1.5rem Georgia,serif}header p{margin:.3rem 0 0;opacity:.92}
h2{color:var(--pine);font-size:1.1rem;margin:12px 0 5px;break-after:avoid;border-bottom:2px solid var(--line)}h3{color:var(--brandy);font-size:1rem;margin:12px 0 4px}
.cols{display:grid;grid-template-columns:1.1fr 1fr;gap:18px}.facts th{text-align:left;vertical-align:top;padding:2px 10px 2px 0;white-space:nowrap;color:var(--muted);font-weight:600}.facts td{padding:2px 0}
.ask{color:var(--brandy);font-style:italic}
.chip{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:1px 8px;margin:2px 2px;font-size:.85rem;background:var(--cream)}
.chip.done{background:#dfeee4}.chip.doing{background:#fbe9c2}
ol{padding-left:1.6rem;margin:4px 0}ol li{margin:2px 0;break-inside:avoid}ol li small{display:block;color:var(--muted)}
.box{display:inline-block;width:13px;height:13px;border:1.5px solid #333;border-radius:2px;margin-right:6px;vertical-align:-2px}
.b{font-size:.75rem;border-radius:4px;padding:0 5px;margin-left:4px}.b.law{background:#f6e3c3;color:#6b3b0f}.b.plat{background:#dfeee4;color:#24452f}
.t{width:100%;border-collapse:collapse}.t th,.t td{border-bottom:1px solid var(--line);padding:4px 6px;text-align:left;vertical-align:top}.t .grp th{background:var(--cream)}.have{width:70px}
.meta{border:1px dashed var(--line);padding:6px 8px}
.rules li{margin:6px 0}.page{page-break-after:always;height:0}
@media screen{.page{border-top:2px dashed var(--line);margin:20px 0}}
@page{margin:14mm 12mm}
</style></head><body>
${units.map(sheet).join('\n')}
<div class="rulespage"><header><h1>What the rules ask</h1><p>Wisconsin's lodging rule (ATCP 72), Airbnb and Vrbo, and best practice. Checked ${esc(R.CHECKED)}. Each item is already on the turnover list, the deep-clean schedule or the owner's list.</p></header>${rules}</div>
</body></html>`;
fs.writeFileSync(out, html); console.log('wrote ' + out + ' (' + units.length + ' units)');
