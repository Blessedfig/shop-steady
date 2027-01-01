// Run: node tests/access-test.js [screenshot folder]. Demo-mode check of Keys and access (access.js):
// the usual list fills in, holders tick, a typed password or code is refused, "Someone's leaving" builds the checklist
// from that person's ticks and ticking it updates the list, the owner's plan saves and staff can't open the screen.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
};
(async () => {
  const b = await chromium.launch();
  const errs = [],
    ok = m => console.log('PASS ' + m),
    bad = m => {
      console.log('FAIL ' + m);
      errs.push(m);
    };
  for (const [label, vp] of [
    ['phone', { width: 390, height: 900 }],
    ['desktop', { width: 1280, height: 900 }],
  ]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      let u = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '');
      if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        headers: { 'content-type': types[path.extname(f)] || 'application/octet-stream' },
      });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message));
    p.on('console', m => {
      if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text());
    });
    await p.goto('https://shop.test/shop-steady/app/?demo');
    await p.waitForTimeout(1200);
    const setTier = t =>
      p.evaluate(t => {
        const s = SSApp.state();
        s.tier = t;
        SSApp.save(true);
      }, t);
    const go = async h => {
      await p.evaluate(h => {
        location.hash = h;
      }, h);
      await p.waitForTimeout(350);
    };
    const main = () => p.evaluate(() => document.querySelector('main').textContent);
    const acc = () =>
      p.evaluate(() => {
        const s = SSApp.state();
        return ((s.handmoney || {})[s.site] || {}).access;
      });

    // the secret guard on its own
    const g = await p.evaluate(() => {
      const f = SSAccess.looksSecret;
      return {
        pw: f('password: Fig2024!'),
        mixed: f('Fig2024tree'),
        pin: f('4821'),
        combo: f('12-34-56'),
        where: f('sealed envelope in the store safe'),
        phone: f('Jane 715-555-1234'),
        email: f('owner@store.com'),
        addr: f('723 Sixth Ave'),
        pm: f('1Password Store folder'),
      };
    });
    if (!g.pw || !g.mixed || !g.pin || !g.combo) bad(label + ' guard let a secret through: ' + JSON.stringify(g));
    else if (g.where || g.phone || g.email || g.addr || g.pm)
      bad(label + ' guard blocked a normal entry: ' + JSON.stringify(g));
    else ok(label + ': secret guard refuses passwords/PINs/combos and allows places, phones, emails');

    // staff can't open it
    await setTier('staff');
    await go('#/access');
    if ((await main()).includes('What the store has')) bad(label + ' staff can see Keys and access');
    else ok(label + ': staff are kept out');

    await setTier('owner');
    await go('#/home');
    await go('#/access');
    let t = await main();
    for (const w of [
      'Keys and access',
      'What the store has',
      "Someone's leaving",
      "If I can't run the store",
      'No passwords',
    ])
      if (!t.includes(w)) bad(label + ' missing "' + w + '"');
    await p.click('button:has-text("Add the usual list")');
    await p.waitForTimeout(200);
    let a = await acc();
    if (!a || a.items.length < 10) bad(label + ' usual list not added');
    else ok(label + ': usual list added (' + a.items.length + ')');
    // tick Pat on Store email (shared) and Front door keys, via the data then through the screen
    await p.evaluate(() => {
      const s = SSApp.state(),
        x = s.handmoney[s.site].access;
      x.items.find(i => i.name === 'Store email').holders = ['Pat'];
      x.items.find(i => i.name === 'Front door and back door keys').holders = ['Pat'];
      x.items.find(i => i.name === 'Shopify admin').holders = ['Pat', 'Owner'];
      SSApp.save(true);
    });
    await go('#/home');
    await go('#/access');
    // typing a password into "where" is refused
    const id = (await acc()).items.find(i => i.name === 'Store email').id;
    await p.evaluate(id => {
      document.getElementById('acc-' + id).open = true;
    }, id);
    const where = p.locator('#acc-' + id + ' input[aria-label="Where the password lives"]');
    await where.fill('Fig2024tree!');
    await where.dispatchEvent('change');
    await p.waitForTimeout(100);
    if ((await acc()).items.find(i => i.id === id).where) bad(label + ' a password was saved');
    else ok(label + ': typed password refused');
    await where.fill("Owner's password manager, Store folder");
    await where.dispatchEvent('change');
    await p.waitForTimeout(100);
    if (!/password manager/.test((await acc()).items.find(i => i.id === id).where || ''))
      bad(label + ' a place was not saved');
    else ok(label + ': where it lives saved');
    if (label === 'phone') await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
    await p.screenshot({ path: OUT + '/access-1-list-phone.png' });

    // Someone's leaving
    await p.fill('input[aria-label="Who is leaving"]', 'Pat');
    await p.selectOption('select[aria-label="Why"]', 'fired');
    await p.click('button:has-text("Make their checklist")');
    await p.waitForTimeout(200);
    t = await main();
    for (const w of [
      'Change the Store email password',
      'Take them off Shopify admin',
      'Get their front door and back door keys back',
      'same time as the talk',
    ])
      if (!t.includes(w)) bad(label + ' leaving list missing "' + w + '"');
    if (!t.includes('change it: Pat left')) bad(label + ' shared login not flagged after Pat left');
    else ok(label + ': leaving list built from ticks, shared login flagged');
    await p.locator('.checkrow:has-text("Change the Store email password") input').click();
    await p.waitForTimeout(150);
    const se = (await acc()).items.find(i => i.name === 'Store email');
    if (se.holders.includes('Pat') || (se.changed !== new Date().toISOString().slice(0, 10) && !se.changed))
      bad(label + ' ticking did not update the list: ' + JSON.stringify(se));
    else ok(label + ': ticking removes Pat and marks it changed');
    const needs = await p.evaluate(() =>
      SSAreas.needs
        .map(f => {
          try {
            return f();
          } catch (e) {
            return [];
          }
        })
        .flat()
        .map(x => x.t)
        .join(' | '),
    );
    if (!(await main()).includes('5 of 6 steps left') && !(await main()).includes('of 7 steps left'))
      bad(label + ' ticked step vanished instead of counting down');
    if (!/Pat left: \d+ access step/.test(needs)) bad(label + ' no "needs you" line: ' + needs);
    else ok(label + ": Pat's open steps show under Things that need you");
    if (label === 'phone') {
      await p.evaluate(() =>
        [...document.querySelectorAll('h2')].find(e => /leaving/.test(e.textContent)).scrollIntoView(),
      );
      await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
      await p.screenshot({ path: OUT + '/access-2-leaving-phone.png' });
    }

    // owner plan
    const succ = p.locator('input[aria-label="Who takes over the store"]');
    await succ.fill('Jordan 715-555-0100');
    await succ.dispatchEvent('change');
    const kit = p.locator('input[aria-label="Where the password manager\'s emergency kit is"]');
    await kit.fill('sealed envelope in the store safe');
    await kit.dispatchEvent('change');
    await p.waitForTimeout(100);
    a = await acc();
    if (a.plan.successor !== 'Jordan 715-555-0100' || !/envelope/.test(a.plan.kitAt))
      bad(label + ' plan not saved: ' + JSON.stringify(a.plan));
    else ok(label + ': successor plan saved');
    if (label === 'desktop') {
      await p.evaluate(() =>
        [...document.querySelectorAll('h2')].find(e => /can't run/.test(e.textContent)).scrollIntoView(),
      );
      await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove()));
      await p.screenshot({ path: OUT + '/access-3-plan-desktop.png' });
    }
    // fixp13 (p30): the plan is the owner's alone: a manager neither reads nor edits it
    await setTier('manager');
    await go('#/home');
    await go('#/access');
    if (await p.locator('input[aria-label="Who takes over the store"]').count())
      bad(label + ' manager sees the owner plan');
    else ok(label + ': the owner plan is the owner\'s alone');
    // Learn this lesson shows
    t = await main();
    if (!/Learn this|Keys and access: who can get in/.test(t)) bad(label + ' no Learn this lesson on the screen');
    else ok(label + ': Learn this lesson shown');
    // tile in Settings
    await setTier('owner');
    await go('#/settings');
    if (!(await main()).includes('Keys and access')) bad(label + ' not listed in Settings');
    else ok(label + ': listed in Settings');
    await ctx.close();
  }
  await b.close();
  if (errs.length) {
    console.log('\n' + errs.length + ' problem(s)');
    process.exit(1);
  }
  console.log('\nAll access checks passed');
})();
