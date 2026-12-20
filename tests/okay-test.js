// Run: node tests/okay-test.js [screenshot folder]. Demo-mode check of Waiting for your OK (okay.js): a shift lead
// sees only the box that has likely arrived; a manager sees the reorder draft and the expense too; changing a count
// before OK is logged as a fix; an expense OK lands in Expenses and Undo takes it out again; No sets one aside; the
// owner gets the monthly cap and the nightly switches; Front desk can't open it; the lesson and the guide exist.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  for (const [label, vp] of [['phone', {width:390, height:900}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForFunction(() => window.SSApp && SSApp.VIEWS && SSApp.VIEWS.okay, null, {timeout:15000});
    await p.waitForTimeout(800);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(500); };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    const click = txt => p.evaluate(t => { const b2 = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === t); if (!b2) return false; b2.click(); return true; }, txt);

    await setTier('staff'); await go('#/home'); await go('#/okay');
    if ((await main()).includes('Reorder draft')) bad(label + ' front desk saw the list'); else ok(label + ': Front desk can\'t open it');

    await setTier('lead'); await go('#/home'); await go('#/okay'); let t = await main();
    if (!t.includes('likely arrived') || t.includes('Reorder draft') || t.includes('Menards')) bad(label + ' lead list wrong'); else ok(label + ': Shift lead sees the arrival only');

    await setTier('manager'); await go('#/home'); await go('#/okay'); t = await main();
    for (const w of ['Waiting for your OK', 'likely arrived', 'Reorder draft for VIZ', 'Menards', 'What Claude costs this month', 'Why:']) if (!t.includes(w)) bad(label + ' manager missing "' + w + '"');
    if (t.includes('Owner: cap and nightly jobs')) bad(label + ' manager sees the owner switches'); else ok(label + ': manager sees all three kinds and the spending, not the owner switches');

    // reorder: change a count, OK -> logged as a fix
    await p.evaluate(() => { const i = document.querySelector('main input[aria-label^="Copies of Chainsaw"]'); i.value = '2'; });
    await click('OK, add to the order'); await p.waitForTimeout(400);
    const log1 = await p.evaluate(() => SSApp.state().okDemo.log[0]);
    if (!log1 || log1.action !== 'fix') bad(label + ' changed count not logged as fix: ' + JSON.stringify(log1)); else ok(label + ': changing a count before OK is logged as a fix');

    // expense: OK adds it, Undo removes it
    const before = await p.evaluate(() => (SSApp.state().exp || []).length);
    await click('OK, add to Expenses'); await p.waitForTimeout(400);
    let st = await p.evaluate(() => ({n:(SSApp.state().exp || []).length, last:(SSApp.state().exp || []).slice(-1)[0], it:SSApp.state().okDemo.items.find(i => i.job === 'receipts')}));
    if (st.n !== before + 1 || st.last.amt !== 42.5 || st.last.cat !== 'Supplies' || st.it.status !== 'ok' || st.it.result.exp_id !== st.last.id) bad(label + ' expense OK wrong ' + JSON.stringify(st)); else ok(label + ': expense OK lands in Expenses with its id kept for Undo');
    await click('Show the last 7 days (to undo one)'); await p.waitForTimeout(400);
    await p.evaluate(() => { const card = [...document.querySelectorAll('main .item')].find(x => x.textContent.includes('Menards')); card.querySelector('button').click(); });
    await p.waitForTimeout(400);
    st = await p.evaluate(() => ({n:(SSApp.state().exp || []).length, it:SSApp.state().okDemo.items.find(i => i.job === 'receipts')}));
    if (st.n !== before || st.it.status !== 'waiting') bad(label + ' undo wrong ' + JSON.stringify(st)); else ok(label + ': Undo takes the expense out and the draft waits again');

    // No
    await click('Not yet'); await p.waitForTimeout(300);
    if ((await p.evaluate(() => SSApp.state().okDemo.items.find(i => i.job === 'arrivals').status)) !== 'no') bad(label + ' No did not set it aside'); else ok(label + ': No sets it aside');

    // owner: cap and switches
    await setTier('owner'); await go('#/home'); await go('#/okay'); t = await main();
    if (!t.includes('Owner: AI limit and nightly jobs') || !t.includes('Your plan includes $25.00 of AI') || !t.includes('Run tonight')) bad(label + ' owner switches missing'); else ok(label + ': owner gets the cap and nightly switches');
    const lesson = await p.evaluate(() => !!(window.SSBasicsData && SSBasicsData.lessons.okay && SSGuideData.guides.oklist && SSWhy.screens.okay));
    if (!lesson) bad(label + ' lesson/guide/why missing'); else ok(label + ': lesson, guide and why line are there');
    await p.screenshot({path:path.join(OUT, 'okay-' + label + '.png'), fullPage:true});
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log(errs.length + ' failed'); process.exit(1); }
  console.log('okay-test passed');
})();
