// Build the printable / phone turnover checklist from the shared data (app/upkeep-data.js), so the paper copy and the
// app never disagree. Run: node tools/turnover-sheet.js <out.html>
const fs = require('fs'), path = require('path'), vm = require('vm');
const out = process.argv[2] || 'turnover-checklist.html';
const ctx = {window:{}}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'upkeep-data.js'), 'utf8'), ctx);
const U = ctx.window.SSUpkeepData;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let n = 0;
const rooms = Object.entries(U.TURN_ROOMS).map(([k, [ic, name]]) => {
  const steps = U.TURNOVER.filter(s => s.room === k && s.id !== 'low');
  return `<section><h2>${ic} ${esc(name)}</h2><ol start="${n + 1}">` + steps.map(s => { n++;
    return `<li><label><input type="checkbox"><span><b>${esc(s.t)}</b><small>Why: ${esc(s.why)}</small></span></label></li>`; }).join('') + `</ol></section>`;
}).join('');
const chips = list => list.map(i => `<label class="chip"><input type="checkbox"> ${esc(i)}</label>`).join('');
const kit = Object.entries(U.KIT_GROUPS).map(([g, name]) => `<tr class="grp"><th colspan="5">${esc(name)}</th></tr>` +
  U.KIT.filter(r => r[0] === g).map(r => `<tr><td><input type="checkbox" aria-label="Have it: ${esc(r[1])}"></td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}</td></tr>`).join('')).join('');
const asks = U.TURN_ASK.map(([, q]) => `<li>${esc(q)}<div class="lines"></div></li>`).join('');
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Turnover between guests: checklist</title>
<style>
:root{--pine:#1d4433;--mustard:#f2c14e;--brandy:#b5512a;--cream:#f7f1e3;--line:#d9d2c2;--muted:#5d665f}
*{box-sizing:border-box}body{margin:0;font:16px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2a24;background:var(--cream)}
header{background:var(--pine);color:#fff;padding:18px 20px;border-bottom:4px solid var(--mustard)}
header h1{margin:0;font:600 1.5rem Georgia,serif}header p{margin:.3rem 0 0;opacity:.9}
main{max-width:760px;margin:0 auto;padding:12px 16px 40px}
.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:12px 0}
.meta label{display:block;font-size:.85rem;color:var(--muted)}.meta span{display:block;border-bottom:1px solid #999;height:1.6rem}
h2{color:var(--pine);font-size:1.15rem;margin:22px 0 6px}
ol{padding-left:0;list-style:none;margin:0;counter-reset:s}ol li{counter-increment:s}
ol[start] li::before{content:none}
li label{display:flex;gap:12px;align-items:flex-start;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:6px 0;cursor:pointer}
input[type=checkbox]{width:24px;height:24px;flex:none;margin-top:2px;accent-color:var(--pine)}
li b{font-weight:600}small{display:block;color:var(--muted);font-size:.86rem;margin-top:2px}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{display:inline-flex;gap:6px;align-items:center;background:#fff;border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:.92rem}
.chip input{width:18px;height:18px;margin:0}
.box{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px;margin:8px 0}
.lines{border-bottom:1px solid #aaa;height:1.6rem;margin:4px 0 10px}.lines+.lines{margin-top:0}
.ask li{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:6px 0}
table{width:100%;border-collapse:collapse;background:#fff;font-size:.88rem}td,th{border-bottom:1px solid var(--line);padding:6px;text-align:left;vertical-align:top}
tr.grp th{background:var(--pine);color:#fff}td input{width:18px;height:18px}
.note{color:var(--muted);font-size:.85rem}
.pb{break-before:page}
@media print{body{background:#fff;font-size:11.5pt}header{background:#fff;color:#000;border-bottom:2px solid #000;padding:0 0 6px}
 main{padding:0;max-width:none}li label{border:0;border-bottom:1px solid #ddd;border-radius:0;padding:4px 0;margin:0}
 input[type=checkbox]{width:14px;height:14px}.chip{border:1px solid #999}.box,.ask li{border:1px solid #bbb}h2{margin:12px 0 4px}}
</style></head><body>
<header><h1>Turnover between guests</h1><p>One unit, start to finish. Top to bottom, clean to dirty, floors last.</p></header>
<main>
<div class="meta"><div><label>Unit</label><span></span></div><div><label>Date</label><span></span></div><div><label>Started / finished</label><span></span></div><div><label>Cleaned by</label><span></span></div></div>
${rooms}
<section><h2>✋ Before you leave</h2>
<div class="box"><b>Anything low or out?</b> Tick it so it gets bought before the next guest.
<p class="note">Cleaning kit</p><div class="chips">${chips(U.SUPPLIES.kit)}</div>
<p class="note">For guests</p><div class="chips">${chips(U.SUPPLIES.guest)}</div>
<p class="note">Something else</p><div class="lines"></div></div>
<div class="box"><b>Anything broken, stained or left behind?</b> (photo it, then write it here)<div class="lines"></div><div class="lines"></div></div>
<div class="box"><b>Your way:</b> anything you do differently, or a trick for this unit?<div class="lines"></div><div class="lines"></div></div>
</section>
<section class="pb"><h2>💬 Questions for you</h2>
<p class="note">Answer when you have a minute: write it here, or say it into the app (Teach your store) and it's saved for the next person.</p>
<ol class="ask">${asks}</ol></section>
<section class="pb"><h2>🧺 What each unit and the supply area need</h2>
<p class="note">Tick what's already there; the rest is the shopping list. Prices are rough (Dec 2026), for planning. Linens: 2 to 3 sets per bed, so one is on, one is in the wash and one is spare.</p>
<table><thead><tr><th>Have</th><th>Item</th><th>How many</th><th>Rough price</th><th>Why</th></tr></thead><tbody>${kit}</tbody></table>
</section>
<p class="note">Steps follow CDC cleaning order (high to low, clean to dirty), professional custodial methods and Airbnb's own host advice. Built from the same list as the Downtown Stube app, checked ${esc(U.CHECKED)}.</p>
</main></body></html>`;
fs.writeFileSync(out, html);
console.log('wrote ' + out + ' (' + n + ' steps)');
