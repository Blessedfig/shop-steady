// Run: node tests/okay-test.js [screenshot folder]. Demo-mode check of Waiting for your OK (okay.js): a shift lead
// sees only the box that has likely arrived; a manager sees the reorder draft, the expense, an email to answer and an ad idea too; changing a count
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

    // an email to answer: ready words, what to attach, a real mailto link; OK is logged; Undo brings it back
    const card = w => `[...document.querySelectorAll('main .item')].find(x => x.textContent.includes('${w}'))`;
    let e = await p.evaluate(c => { const x = eval(c), a = [...x.querySelectorAll('a')].find(y => y.textContent === 'Open in my email'); return {ta:x.querySelector('textarea').value, href:a && a.href, t:x.textContent}; }, card('Answer Dana Reed'));
    if (!/^Hi Dana,/.test(e.ta) || !/resale certificate is attached/.test(e.ta) || !/^mailto:dana@example\.com\?subject=Re%3A/.test(e.href) || !/Attach your resale/.test(e.t)) bad(label + ' email answer wrong ' + JSON.stringify(e)); else ok(label + ': an email gets a ready answer that opens in your own email');
    await p.evaluate(c => { const x = eval(c), ta = x.querySelector('textarea'); ta.value += ' PS'; ta.dispatchEvent(new Event('input')); const a = [...x.querySelectorAll('a')].find(y => y.textContent === 'Open in my email'); window.__h = a.href; a.addEventListener('click', v => v.preventDefault()); a.click(); }, card('Answer Dana Reed'));
    await p.waitForTimeout(400);
    e = await p.evaluate(() => ({h:window.__h, st:SSApp.state().okDemo.items.find(i => i.id === 4).status, a:SSApp.state().okDemo.log[0].action}));
    if (!/PS$/.test(e.h) || e.st !== 'ok' || e.a !== 'fix') bad(label + ' email OK wrong ' + JSON.stringify(e)); else ok(label + ': your changes go along, and it is logged');

    // paste any email: works by hand; a money request gets a warning instead of an answer
    const paste = async txt => { await p.evaluate(t => { const d = [...document.querySelectorAll('main details')].find(x => x.textContent.includes('Paste it')); d.open = true; const ta = d.querySelector('textarea'); ta.value = t; [...d.querySelectorAll('button')].find(b => b.textContent === 'Write my answer').click(); }, txt); await p.waitForTimeout(200);
      return p.evaluate(() => { const o = [...document.querySelectorAll('main details')].find(x => x.textContent.includes('Paste it')).querySelector('[role=status]'); return {t:o.textContent, ta:(o.querySelector('textarea') || {}).value || '', a:!!o.querySelector('a[href^=mailto]')}; }); };
    const p1 = await paste('From: Lee Park <lee@example.com>\nSubject: Your order\n\nCan you send photos of the damage?'), p2 = await paste('Our bank details have changed. Can you send payment to the new account?');
    if (!/^Hi Lee,/.test(p1.ta) || !p1.a || p2.a || !/Don't answer it/.test(p2.t)) bad(label + ' paste wrong ' + JSON.stringify([p1, p2])); else ok(label + ': a pasted email gets an answer; a money request gets a warning');

    // something to tell people about: budget math, OK makes a post draft (never posted), Undo removes it
    let g = await p.evaluate(c => { const x = eval(c), u = x.querySelector('input[type=number]'), one = x.textContent; u.value = '90'; u.dispatchEvent(new Event('input')); const two = x.textContent; u.value = '20'; u.dispatchEvent(new Event('input')); return {one, two}; }, card('Tell people about The Night'));
    if (!/bring 3 extra sales/.test(g.one) || !/you only have 8/.test(g.two)) bad(label + ' ad math wrong ' + JSON.stringify(g)); else ok(label + ': the ad says how many extra sales it needs, and warns when it can\'t pay');
    await click('OK, make it a post'); await p.waitForTimeout(600);
    g = await p.evaluate(() => { const i = SSApp.state().okDemo.items.find(x => x.id === 5), q = SSApp.state().social.posts.find(x => x.id === (i.result || {}).post_id); return {st:i.status, q, hash:location.hash, cap:(document.querySelector('main textarea[name=caption]') || {}).value}; });
    if (g.st !== 'ok' || !g.q || g.q.status !== 'waiting' || g.q.boost.need !== 3 || !g.hash.startsWith('#/post/edit=') || !/Night Circus/.test(g.cap || '')) bad(label + ' ad OK wrong ' + JSON.stringify(g)); else ok(label + ': OK opens the draft post to add a photo; nothing went out');
    await go('#/social'); if (!/Ad idea: \$20/.test(await main())) bad(label + ' ad idea missing on Social posts');
    await go('#/okay'); await click('Show the last 7 days (to undo one)'); await p.waitForTimeout(300);
    await p.evaluate(c => { const x = eval(c); [...x.querySelectorAll('button')].find(b => b.textContent === 'Undo').click(); }, card('Tell people about The Night')); await p.waitForTimeout(400);
    g = await p.evaluate(() => ({st:SSApp.state().okDemo.items.find(x => x.id === 5).status, n:SSApp.state().social.posts.filter(x => /Night Circus/.test(x.item)).length}));
    if (g.st !== 'waiting' || g.n) bad(label + ' ad undo wrong ' + JSON.stringify(g)); else ok(label + ': Undo takes the draft post away again');

    // owner: cap and switches
    await setTier('owner'); await go('#/home'); await go('#/okay'); t = await main();
    if (!t.includes('Owner: AI limit and nightly jobs') || !t.includes('Your plan includes $15.00 of AI') || !t.includes('Run tonight')) bad(label + ' owner switches missing'); else ok(label + ': owner gets the cap and nightly switches');
    const lesson = await p.evaluate(() => !!(window.SSBasicsData && SSBasicsData.lessons.okay && SSGuideData.guides.oklist && SSWhy.screens.okay));
    if (!lesson) bad(label + ' lesson/guide/why missing'); else ok(label + ': lesson, guide and why line are there');
    await p.screenshot({path:path.join(OUT, 'okay-' + label + '.png'), fullPage:true});
    await ctx.close();
  }
  await b.close();
  if (errs.length){ console.log(errs.length + ' failed'); process.exit(1); }
  console.log('okay-test passed');
})();
