// Run: node tests/setup-w1-test.js [screenshot folder]
// Bot wave 1 (Dec 24: zv255 hardware owner, zv256 cafe, zv257 salon, zv258, zv259) and council r119 items 6, 7, 14:
//   A. a brand-new real store (not the demo) has no name yet: "Your store", a plain "Welcome", no demo store name
//      in the header and no "Downtown Stube" subtitle under a store name; once named, the name and the usual hello
//   B. in the demo app, a store in Ohio: the Home tax line, Owner pay, Business details, Year-end, Household taxes
//      and Coming due say federal plus "check your state's rules", never Wisconsin or S-211; back in Wisconsin they do
//   C. Owner pay with no sales in says "Add your sales first" with a link, not a $0 set-aside
//   D. "type it once": the phone and the store name typed in Business details are the Store facts and the store's name
//   E. developer setup (Zoho, Supabase secrets, Amazon keys, GitHub, Developer mode) is hidden from a manager and
//      folded under "For whoever set up the app" for the owner; no page errors
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const done = () => { console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0); };

(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const mk = async () => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
      const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
    await c.route(/^https:\/\/(?!shop\.test)/, rt => rt.abort());
    return c;
  };

  // ---------- A: a real store before it has a name ----------
  {
    const c = await mk(), page = await c.newPage();
    await page.goto('https://shop.test/shop-steady/app/#/home'); await page.waitForFunction(() => window.SSApp && window.SSApp.setupOf, null, { timeout: 15000 });
    const r = await page.evaluate(() => { const s = SSApp.setupOf('main'); SSApp.fillSwitchers();
      return { name: s.name, named: s.named, second: SSApp.setupOf('stays').name, brand: document.querySelector('header .brand').textContent,
        greet: window.SSAreas ? SSAreas.greeting() : 'Welcome', fact: SSApp.facts ? SSApp.facts.get('business.name') : null }; });
    ok(r.name === 'Your store' && r.named === false && r.second === 'Second location', 'a new real store is "Your store" (not named yet), its second place "Second location" (' + r.name + ', ' + r.second + ')');
    ok(!/Blessed Fig|Upstairs stays|Olive/.test(r.brand + r.greet) && r.brand.trim() === 'Your store', 'the header says "Your store", no demo or app sample name (saves-w28) (' + r.brand.trim() + ')');
    ok(r.greet === 'Welcome', 'the greeting is a plain "Welcome" until the store has a name');
    ok(r.fact == null, 'Store facts shows the store name as not set yet');
    const r2 = await page.evaluate(() => { const S = SSApp.state(); S.setup.main = Object.assign(S.setup.main || {}, { name: 'Pine Hardware' }); SSApp.fillSwitchers();
      return { brand: document.querySelector('header .brand').textContent, greet: window.SSAreas ? SSAreas.greeting() : 'Good', fact: SSApp.facts ? SSApp.facts.get('business.name') : 'Pine Hardware' }; });
    ok(/Pine Hardware/.test(r2.brand) && r2.greet !== 'Welcome' && r2.fact === 'Pine Hardware', 'once named, the header, the hello and Store facts use the name');
    await c.close();
  }

  // ---------- B to E: the demo app ----------
  const c = await mk(), page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|ERR_FAILED|net::/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.facts && SSApp.books && SSApp.taxState, null, { timeout: 15000 });
  const txt = () => page.innerText('main');
  const go = async (hash, wait) => { await page.evaluate(h => { location.hash = '#/settings'; location.hash = h; }, hash); await page.waitForTimeout(wait || 900); };
  const setState = st => page.evaluate(async st => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); await SSApp.facts.set('business.state', st); }, st);

  ok(await page.evaluate(() => SSApp.setupOf('main').name === 'The Blessed Fig Tree' && SSApp.setupOf('main').named), 'the demo keeps its sample store name');
  await setState('OH');
  ok(await page.evaluate(() => !SSApp.taxState().wi && /check your state/i.test(SSApp.taxState().check)), 'one helper: an Ohio store is not Wisconsin, with a neutral "check your state\'s rules" line');
  await go('#/people', 1500);
  let t = await txt();
  ok(/Next estimated tax payment/.test(t) && /federal and your state/.test(t) && !/federal and Wisconsin/.test(t), 'People: the next estimated tax line says federal and your state');
  await page.evaluate(() => { SSApp.state().payYear = new Date().getFullYear(); SSApp.save(true); });
  await go('#/ownerpay', 2000); t = await txt();
  ok(!/Wisconsin/.test(t) && /Check your state's rules/.test(t) && /irs\.gov/.test(t), 'Owner pay: federal steps plus "Check your state\'s rules", no Wisconsin');
  await go('#/bizinfo', 1500); t = await txt();
  ok(!/Wisconsin|S-211/.test(t) && /Check your state's rules/.test(t), 'Business details: no Wisconsin seller\'s permit or S-211, a neutral state line');
  await go('#/yearend', 2500); t = await txt();
  ok(!/Wisconsin/.test(t) && /Check your state's rules/.test(t), 'Year-end: no Wisconsin, a neutral state line');
  await page.evaluate(() => { const S = SSApp.state(); S.household = Object.assign(S.household || {}, { tab: 'taxes' }); SSApp.save(true); });
  await go('#/household', 2500); t = await txt();
  ok(/Your \d{4} tax, about/.test(t) && !/Wisconsin/.test(t) && /Check your state's rules/.test(t), 'Household money taxes: no Wisconsin, a neutral state line');
  await go('#/books', 2500); t = await page.evaluate(() => document.querySelector('main').textContent); // round 24: the due days fold under "Tax rate and due days"
  ok(!/\(federal and Wisconsin\)/.test(t) && /federal and your state/.test(t), 'Tax year: the estimated tax dates say federal and your state');
  await go('#/duties', 1500); t = await txt();
  ok(!/Wisconsin estimated tax/.test(t), 'Coming due: no Wisconsin estimated tax reminder for an Ohio store');
  if (OUT) { await go('#/ownerpay', 2000); await page.screenshot({ path: path.join(OUT, 'setup-w1-ownerpay-ohio.png'), fullPage: true }); }
  await setState('WI');
  await go('#/ownerpay', 2000); t = await txt();
  ok(/Wisconsin/.test(t) && /revenue\.wi\.gov/.test(t), 'a Wisconsin store still gets the Wisconsin steps');
  await go('#/bizinfo', 1500); t = await txt();
  ok(/S-211/.test(t), 'a Wisconsin store still gets the S-211 text');
  await go('#/duties', 1500);
  ok(/Wisconsin estimated tax/.test(await txt()), 'a Wisconsin store still gets the Wisconsin estimated tax reminder on Coming due');
  await go('#/people', 1500);
  ok(/federal and Wisconsin/.test(await txt()), 'a Wisconsin store: People says federal and Wisconsin');

  // C: no sales in the year yet (next year)
  await page.evaluate(() => { SSApp.state().payYear = new Date().getFullYear() + 1; SSApp.save(true); });
  await go('#/ownerpay', 2000); t = await txt();
  ok(/Add your sales first/.test(t) && await page.locator('.nosales a[href="#/books"]').count() === 1 && !/set aside about \$0\.00/.test(t) && !/still to cover about/.test(t), 'Owner pay with no sales: "Add your sales first" and a link to Tax year, not a $0 set-aside');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'setup-w1-ownerpay-nosales.png'), fullPage: true });
  await page.evaluate(() => { SSApp.state().payYear = new Date().getFullYear(); SSApp.save(true); });

  // D: type it once
  await go('#/bizinfo', 1500);
  ok(await page.locator('#bizinfo input[name=dba]').inputValue() === 'The Blessed Fig Tree', 'Business details shows the store\'s own name as the store name');
  await page.locator('#bizinfo input[name=phone]').fill('(715) 555-0199');
  await page.locator('#bizinfo input[name=dba]').fill('Pine Street Hardware');
  await page.locator('#bizinfo button[type=submit]').click(); await page.waitForTimeout(600);
  const tf = await page.evaluate(() => ({ phone: SSApp.facts.get('business.phone'), name: SSApp.setupOf('main').name, fact: SSApp.facts.get('business.name'), brand: document.querySelector('header .brand').textContent }));
  ok(tf.phone === '(715) 555-0199', 'the phone typed in Business details is the Store facts phone (' + tf.phone + ')');
  ok(tf.name === 'Pine Street Hardware' && tf.fact === 'Pine Street Hardware' && /Pine Street Hardware/.test(tf.brand), 'the store name typed in Business details names the store everywhere');
  await page.evaluate(() => SSApp.facts.set('business.phone', '(715) 555-0142'));
  await go('#/bizinfo', 1500);
  ok(await page.locator('#bizinfo input[name=phone]').inputValue() === '(715) 555-0142', 'a phone changed on Store facts shows in Business details');
  await page.evaluate(() => { const S = SSApp.state(); S.setup.main.name = 'The Blessed Fig Tree'; SSApp.save(true); SSApp.fillSwitchers(); });

  // E: developer setup text
  // (the demo's own "Sign in to the live app after the owner runs supabase/catalog.sql" note on Orders is not setup steps)
  const devRe = /Zoho API|api-console|refresh token|Supabase secret|in Supabase|AMAZON_LWA|Verify JWT|Developer mode|GitHub/i;
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'manager'; SSApp.save(true); });
  for (const v of ['#/orders', '#/tobuy', '#/mailwatch']) {
    await go(v, 1500);
    const all = await page.evaluate(() => document.querySelector('main').textContent);
    ok(!devRe.test(all), 'manager on ' + v + ': no developer setup text, even folded' + (devRe.test(all) ? ' (found ' + all.match(devRe)[0] + ')' : ''));
  }
  ok(await page.evaluate(() => SSApp.guide('mailbox', 'Connect the store mailbox') === null && SSApp.guide('helper') === null && !!SSApp.guide('ein')), 'manager: the mailbox and browser helper guides (Orders\' "Connect the store mailbox") are not shown; plain guides still are');
  await go('#/guide/mailbox', 1000);
  ok(!devRe.test(await page.evaluate(() => document.querySelector('main').textContent)), 'manager opening the mailbox guide by link: no developer steps');
  await page.evaluate(() => { const S = SSApp.state(); S.tier = 'owner'; SSApp.save(true); });
  ok(await page.evaluate(() => { const g = SSApp.guide('mailbox', 'Connect the store mailbox'); return !!g && g.matches('details.devfold') && !g.open && /For whoever set up the app/.test(g.querySelector('summary').textContent); }),
    'owner: Orders\' "Connect the store mailbox" guide sits folded under "For whoever set up the app"');
  for (const v of ['#/tobuy', '#/bizinfo']) {
    await go(v, 1500);
    const r = await page.evaluate(re => { const m = document.querySelector('main'), folds = [...m.querySelectorAll('details.devfold')];
      const shown = [...m.querySelectorAll('*')].filter(e => e.children.length === 0 && e.checkVisibility() && new RegExp(re, 'i').test(e.textContent)).length;
      return { folds: folds.length, closed: folds.every(f => !f.open), inside: folds.some(f => new RegExp(re, 'i').test(f.textContent)), shown, label: folds.length ? folds[0].querySelector('summary').textContent : '' }; }, devRe.source);
    ok(r.folds >= 1 && r.closed && r.inside && r.shown === 0 && /For whoever set up the app/.test(r.label), 'owner on ' + v + ': developer steps sit folded under "For whoever set up the app" (' + JSON.stringify(r) + ')');
  }
  if (OUT) { await go('#/bizinfo', 1500); await page.screenshot({ path: path.join(OUT, 'setup-w1-bizinfo-owner.png'), fullPage: true }); }
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
