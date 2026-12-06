// Run: node tests/connectai-test.js [screenshot folder]. Demo-mode check of Connect your AI (connectai.js) and the
// "Allow this AI?" page (connect-ai.html): the owner's switch and level cap, suggestions waiting for a person,
// Accept putting each kind where the app keeps it (Quick notes, running order list, Expenses), Dismiss, Front desk
// seeing the steps but no suggestions or switch, a shift lead seeing no expenses, the lesson and guide, and the
// consent page showing who asks, where it returns to, and what it can't do.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.wasm':'application/wasm'};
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
    await p.goto('https://shop.test/shop-steady/app/?demo'); await p.waitForTimeout(1200);
    const setTier = t => p.evaluate(t => { const s = SSApp.state(); s.tier = t; SSApp.save(true); }, t);
    const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    const st = () => p.evaluate(() => { const s = SSApp.state(); return {d:s.aiDemo, wants:((s.wants || {}).list || []).length, exp:(s.exp || []).length,
      q:(((s.listorders || {})[s.site] || {}).queue || []).length}; });

    // Front desk: the steps and things to ask, no switch, no suggestions
    await setTier('staff'); await go('#/home'); await go('#/connectai');
    let t = await main();
    for (const w of ['Connect your AI', 'Connect it', 'Things to ask', 'store-mcp']) if (!t.includes(w)) bad(label + ' staff missing "' + w + '"');
    if (t.includes('Waiting for you') || t.includes('Turn off') || /Accept/.test(await p.evaluate(() => [...document.querySelectorAll('main button')].map(b => b.textContent).join('|')))) bad(label + ' staff sees suggestions or the switch');
    else ok(label + ': Front desk gets the steps and things to ask, no switch, no suggestions');

    // shift lead: notes and order lines, no expense
    await setTier('lead'); await go('#/home'); await go('#/connectai'); t = await main();
    if (!t.includes('Waiting for you') || t.includes('Menards')) bad(label + ' lead list wrong'); else ok(label + ': Shift lead sees notes and order lines, not expenses');

    // owner: switch, cap, all three, the learn strip
    await setTier('owner'); await go('#/home'); await go('#/connectai'); t = await main();
    for (const w of ['AI connections', 'Highest level an AI may act at', 'Waiting for you', 'Menards', 'Sample Manga, Vol. 2', 'puzzle of Antigo', 'Claude', 'ChatGPT', 'Last checked']) if (!t.includes(w)) bad(label + ' owner missing "' + w + '"');
    if (!(await p.evaluate(() => !!document.querySelector('main .learnthis, main .lt-mini')))) bad(label + ' no Learn this strip'); else ok(label + ': Learn this strip on the screen');
    await p.screenshot({path:OUT + '/connectai-1-owner-' + label + '.png', fullPage:label === 'phone'});
    const before = await st();
    await p.selectOption('main select[aria-label="Highest level an AI may act at"]', 'lead'); await p.waitForTimeout(300);
    if ((await st()).d.cap !== 'lead') bad(label + ' cap not saved'); else ok(label + ': level cap saved');
    // accept the note, the order line and the expense
    const acceptOn = async text => { await p.locator('main .item', {hasText:text}).locator('button', {hasText:'Accept'}).click(); await p.waitForTimeout(400); };
    await acceptOn('puzzle of Antigo'); await acceptOn('Sample Manga, Vol. 2'); await acceptOn('Menards');
    const after = await st();
    if (after.wants !== before.wants + 1) bad(label + ' note not added to Quick notes'); else ok(label + ': accepted note joins Quick notes');
    if (after.q !== before.q + 1) bad(label + ' order line not on the running order list'); else ok(label + ': accepted line joins the running order list');
    if (after.exp !== before.exp + 1) bad(label + ' expense not added'); else ok(label + ': accepted expense joins Expenses');
    if (after.d.drafts.some(d => d.status === 'waiting')) bad(label + ' something still waiting'); else ok(label + ': nothing left waiting');
    const w = await p.evaluate(() => { const s = SSApp.state(); return s.wants.list[0]; });
    if (w.via !== 'ai' || !/via AI/.test(w.by)) bad(label + ' accepted note not marked as from AI: ' + JSON.stringify(w)); else ok(label + ': accepted note says it came through AI');
    // dismiss: a new one goes away without touching the records
    await p.evaluate(() => { const s = SSApp.state(); s.aiDemo.drafts.push({id:9, site:s.site, kind:'note', note_text:'Dismiss me', by_name:'Pat', status:'waiting'}); SSApp.save(true); });
    await go('#/home'); await go('#/connectai');
    const w0 = (await st()).wants;
    await p.locator('main .item', {hasText:'Dismiss me'}).locator('button', {hasText:'Dismiss'}).click(); await p.waitForTimeout(400);
    const s2 = await st();
    if (s2.wants !== w0 || s2.d.drafts.find(d => d.id === 9).status !== 'dismissed') bad(label + ' dismiss wrong'); else ok(label + ': Dismiss leaves the records alone');
    // turn off
    await p.click('main button:has-text("Turn off")'); await p.waitForTimeout(300);
    if ((await st()).d.on) bad(label + ' did not turn off'); else ok(label + ': owner turns it off');
    await p.click('main button:has-text("Turn on")'); await p.waitForTimeout(300);
    // the setup guide renders for the owner
    await go('#/guide/aiconnect'); t = await main();
    if (!/Supabase/.test(t) || !/store-mcp/.test(t)) bad(label + ' setup guide missing'); else ok(label + ': owner setup guide renders');
    // the lesson opens
    await p.evaluate(() => { location.hash = '#/connectai'; }); await p.waitForTimeout(400);

    // the "Allow?" page
    const c = await ctx.newPage();
    c.on('pageerror', e => bad(label + ' consent pageerror: ' + e.message)); c.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' consent ' + m.text()); });
    await c.goto('https://shop.test/shop-steady/app/connect-ai.html?demo'); await c.waitForTimeout(500);
    t = await c.evaluate(() => document.body.innerText);
    for (const w of ['Allow Claude?', 'claude.ai', 'It can\'t', 'Change anything by itself', 'Allow', 'Don\'t allow', 'Owner']) if (!t.includes(w)) bad(label + ' consent missing "' + w + '"');
    await c.screenshot({path:OUT + '/connectai-2-allow-' + label + '.png', fullPage:true});
    await c.click('button:has-text("Allow")'); await c.waitForTimeout(150);
    if (!/would now be connected/.test(await c.evaluate(() => document.body.innerText))) bad(label + ' allow did nothing'); else ok(label + ': Allow page shows who, where it returns, what it can and can\'t do');
    await c.goto('https://shop.test/shop-steady/app/connect-ai.html'); await c.waitForTimeout(300);
    // no demo flag and a real config, no authorization id: explains instead of failing
    if (!/opens by itself/.test(await c.evaluate(() => document.body.innerText))) bad(label + ' consent without an id should explain'); else ok(label + ': consent page without a request explains itself');
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log('\n' + errs.length + ' problem(s)'); process.exit(1); }
  console.log('\nConnect your AI: all checks passed');
})();
