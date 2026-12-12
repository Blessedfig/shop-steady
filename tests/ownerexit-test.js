// Run: node tests/ownerexit-test.js. Demo-mode check of "When an owner leaves" (ownerexit.js): owner-only, the four
// paths render, the leaving paths add the name sweep, ticks and notes save, account numbers in notes are refused,
// and Keys and access links to it.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.wasm':'application/wasm'};
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  const ctx = await b.newContext({viewport:{width:390, height:900}, serviceWorkers:'block'});
  await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => bad('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(m.text()); });
  await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
  const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
  const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); };
  const main = () => p.evaluate(() => document.querySelector('main').textContent);
  const X = () => p.evaluate(() => { const s = SSApp.state(); return ((s.handmoney || {})[s.site] || {}).ownerexit || {}; });

  await setTier('manager'); await go('#/ownerexit');
  if ((await main()).includes('Divorce or separation')) bad('a manager can see the owner-exit screen'); else ok('manager kept out');

  await setTier('owner'); await go('#/home'); await go('#/ownerexit');
  let t = await main();
  for (const w of ['When an owner or partner leaves','Setting it up right','A partner or co-owner leaves','Divorce or separation','Selling or handing the store over','Bring to the lawyer','not legal advice']) if (!t.includes(w)) bad('missing "' + w + '"');
  ok('owner sees the four paths');

  await p.click('button:has-text("Setting it up right")'); await p.waitForTimeout(250);
  t = await main();
  if (!t.includes('operating agreement') || t.includes('Take their name off everything')) bad('start path wrong'); else ok('start path: formation steps, no sweep');

  await p.click('button:has-text("Divorce or separation")'); await p.waitForTimeout(250);
  t = await main();
  if (!t.includes('Register of Deeds') || !t.includes('Take their name off everything') || !t.includes('POS')) bad('divorce path wrong'); else ok('divorce path with the name sweep');
  const total = Number((t.match(/of (\d+) steps left/) || [])[1]);
  await p.locator('main input[type=checkbox]').first().check(); await p.waitForTimeout(150);
  let x = await X();
  if (!x.done || !x.done.decree) bad('tick did not save'); else ok('tick saved with a date');
  t = await main();
  if (!t.includes((total - 1) + ' of ' + total + ' steps left')) bad('count did not update'); else ok('steps-left count updates');

  const note = p.locator('main input[type=text]').first();
  await note.fill('acct 123456789'); await note.dispatchEvent('change'); await p.waitForTimeout(150);
  x = await X(); if (x.notes && x.notes.decree) bad('account number saved in a note'); else ok('account numbers refused in notes');
  await note.fill('certified copy from Clerk of Court'); await note.dispatchEvent('change'); await p.waitForTimeout(150);
  x = await X(); if (!x.notes || !/Clerk/.test(x.notes.decree)) bad('plain note not saved'); else ok('plain note saved');

  await go('#/access'); t = await main();
  if (!t.includes('When an owner leaves')) bad('Keys and access does not link to it'); else ok('Keys and access links to it');

  await b.close();
  if (errs.length){ console.log(errs.length + ' failure(s)'); process.exit(1); } console.log('all ok');
})();
