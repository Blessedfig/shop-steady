// Run: node tests/dutygive-w41-test.js [screenshot folder]
// fixw41 (security read of v428), demo store, Thursday Dec 31, 2026. Owner duties "Give to <person>":
//   1. Who it was given to, and when, is kept in duties (owner only): d.givenTo[duty] = {id, name, at}. The rhythm
//      entry in the handbook is only a copy.
//   2. A clerk removes the copy: the owner's Owner duties and Needs you say "Max's copy of ... is gone", the duty is
//      back on the owner's list, with Take it back / Give it again to Max / Give to someone else.
//   3. Give it again makes the copy again (owner only, own device; on a shared device it says so instead).
//   4. A changed copy (another day) is flagged too.
//   5. Max has left: "Max has left"; Give to someone else moves it to Sam.
//   6. Sam is gone from the team: "no longer on the team"; Take it back clears off, the record and the copy.
//   7. Someone with no PIN and no login: "can't sign in or clock in" with Set a PIN.
//   8. A duty given before this round (off + copy, no record) is adopted as the record on the owner's screen.
//   9. A staff view never writes the record or makes a copy; Could it run without you? counts only working copies.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const flat = x =>
  String(x || '')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date(2026, 11, 31, 10) });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && SSApp.allLoaded && SSApp.allLoaded() && window.SSShifts && window.SSDuties,
    null,
    { timeout: 60000 },
  );
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier, wait) => {
    await page.evaluate(
      ([hs, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(wait || 1200);
  };
  const text = async s =>
    flat(
      await page
        .locator(s || 'main')
        .first()
        .innerText()
        .catch(() => ''),
    );
  const shot = async (n, sel) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    if (sel)
      await page
        .locator(sel)
        .first()
        .screenshot({ path: path.join(OUT, n + '.png') })
        .catch(() => {});
    else await page.screenshot({ path: path.join(OUT, n + '.png') });
  };
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const lastToast = () =>
    page.evaluate(() => {
      const t = [...document.querySelectorAll('.toast')].map(x => x.innerText.trim()).filter(Boolean);
      return t[t.length - 1] || '';
    });


  const D = () => page.evaluate(() => {
    const S = SSApp.state();
    return {
      g: JSON.parse(JSON.stringify(S.duties[S.site].givenTo || {})),
      off: !!S.duties[S.site].off.deposit,
      r: (S.handbook[S.site].rhythm || []).filter(x => x.duty === 'deposit').map(x => ({ who: x.who, day: x.day, id: x.id })),
      onList: SSDuties.duties().some(x => x.id === 'deposit'),
      needs: SSAreas.needsList().map(x => x.t).filter(t => /deposit/i.test(t)),
    };
  });
  const tap = async label => {
    const n = await page.evaluate(l => {
      const b = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === l);
      if (b) b.click();
      return !!b;
    }, label);
    await page.waitForTimeout(500);
    return n;
  };
  const bad = () => text('main .givebad');

  await page.evaluate(() => {
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const S = SSApp.state(),
      site = S.site;
    S.setup[site] = Object.assign({}, S.setup[site], { quick: { done: true } });
    const own = (S.shifts.team[site] || []).filter(p => p.tier === 'owner');
    S.shifts.team[site] = own.concat([
      { id: 'w41m', n: 'Max', tier: 'manager', pinHash: 'x' },
      { id: 'w41s', n: 'Sam', tier: 'staff', pinHash: 'x' },
      { id: 'w41j', n: 'Jo', tier: 'staff' },
    ]);
    S.handbook = S.handbook || {};
    S.handbook[site] = Object.assign(S.handbook[site] || {}, { rhythm: [] });
    S.duties = S.duties || {};
    S.duties[site] = Object.assign(S.duties[site] || {}, { off: {}, givenTo: {} });
    SSApp.save(true);
  });

  await step('1', async () => {
    await go('#/duties/all', 'owner');
    const sel = page.locator('main select[aria-label^="Give Take the cash deposit"]');
    await sel.evaluate(x => (x.closest('details').open = true));
    await sel.selectOption({ label: 'Max' });
    await page.waitForTimeout(500);
    const d = await D();
    ok(d.g.deposit && d.g.deposit.id === 'w41m' && d.g.deposit.name === 'Max' && /^2026-12-31T/.test(d.g.deposit.at), '1. the record: ' + JSON.stringify(d.g.deposit));
    ok(d.r.length === 1 && d.r[0].who === 'Max' && d.off && !d.onList && !d.needs.length, '1. a copy for Max, off the owner list, nothing in Needs you');
    ok(!(await bad()), '1. no warning while the copy works');
  });

  await step('2', async () => {
    // a clerk removes it on the handbook's weekly list
    await page.evaluate(() => {
      const S = SSApp.state();
      S.tier = 'staff';
      S.handbook[S.site].rhythm = S.handbook[S.site].rhythm.filter(x => x.duty !== 'deposit');
      SSApp.save(true);
    });
    await go('#/duties', 'owner');
    const t = await bad(),
      d = await D();
    ok(/Max's copy of "Take the cash deposit[^"]*" is gone/.test(t), '2. Owner duties says the copy is gone: ' + t.slice(0, 120));
    ok(d.onList && d.off && d.g.deposit, '2. back on the owner list (record kept)');
    ok(d.needs.length === 1 && /Max's copy/.test(d.needs[0]), '2. Needs you: ' + d.needs.join(' | '));
    ok(/Take it back/.test(t) && /Give it again to Max/.test(t) && (await page.locator('main .givebad select[aria-label^="Give to someone else"]').count()) === 1,
      '2. Take it back, Give it again, Give to someone else');
    await shot('w41-gone', 'main .givebad');
    ok(d.r.length === 0, '2. nothing re-made the copy by itself');
  });

  await step('3', async () => {
    await page.evaluate(() => { SSApp.clockShared = () => true; });
    await go('#/duties', 'owner');
    ok((await page.locator('main .givebad button', { hasText: 'Give it again' }).count()) === 0 && /Give it again from your own phone/.test(await bad()),
      '3. on a shared device: no Give it again button');
    await page.evaluate(() => { delete SSApp.clockShared; });
    await go('#/duties', 'owner');
    ok(await tap('Give it again to Max'), '3. tapped Give it again');
    const d = await D();
    ok(d.r.length === 1 && d.r[0].who === 'Max' && d.r[0].day === 'daily' && !d.onList && !d.needs.length, '3. copy back, off the list again');
    ok(!(await bad()), '3. warning gone');
  });

  await step('4', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].rhythm.find(x => x.duty === 'deposit').day = 'mon'; SSApp.save(true); });
    await go('#/duties', 'owner');
    ok(/Max's copy of "Take the cash deposit[^"]*" was changed/.test(await bad()), '4. a changed copy is flagged');
    ok((await D()).onList, '4. and back on the owner list');
  });

  await step('5', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site].find(p => p.id === 'w41m').left = '2026-12-30'; SSApp.save(true); });
    await go('#/duties', 'owner');
    ok(/Max has left, so nobody does/.test(await bad()), '5. Max has left: ' + (await bad()).slice(0, 80));
    ok((await page.locator('main .givebad button', { hasText: 'Give it again' }).count()) === 0, '5. no Give it again to someone who left');
    const sel = page.locator('main .givebad select[aria-label^="Give to someone else"]');
    const opts = await sel.locator('option').allTextContents();
    ok(!opts.includes('Max') && opts.includes('Sam'), '5. choices: ' + opts.join(','));
    await sel.selectOption({ label: 'Sam' });
    await page.waitForTimeout(500);
    const d = await D();
    ok(d.g.deposit.id === 'w41s' && d.r.length === 1 && d.r[0].who === 'Sam' && !d.onList && !d.needs.length, '5. given to Sam now');
  });

  await step('6', async () => {
    await page.evaluate(() => { const S = SSApp.state(); S.shifts.team[S.site] = S.shifts.team[S.site].filter(p => p.id !== 'w41s'); SSApp.save(true); });
    await go('#/duties', 'owner');
    ok(/Sam is no longer on the team/.test(await bad()), '6. gone from the team');
    ok(await tap('Take it back'), '6. tapped Take it back');
    const d = await D();
    ok(!d.off && !d.g.deposit && d.r.length === 0 && d.onList && !d.needs.length, '6. yours again: off cleared, record and copy gone');
  });

  await step('7', async () => {
    await go('#/duties/all', 'owner');
    const sel = page.locator('main select[aria-label^="Give Take the cash deposit"]');
    await sel.evaluate(x => (x.closest('details').open = true));
    await sel.selectOption({ label: 'Jo' });
    await page.waitForTimeout(500);
    await go('#/duties', 'owner');
    const t = await bad();
    ok(/Jo can't sign in or clock in/.test(t) && (await page.locator('main .givebad a[href="#/team"]').count()) === 1, '7. no PIN, no login: ' + t.slice(0, 90));
    await tap('Take it back');
  });

  await step('8', async () => {
    // given before this round: off + a copy, no record
    await page.evaluate(() => {
      const S = SSApp.state();
      S.handbook[S.site].rhythm.push({ id: 'old1', t: 'Take the cash deposit', href: '', day: 'daily', who: 'Sam', duty: 'deposit', at: '2026-12-29T10:00:00Z' });
      S.shifts.team[S.site].push({ id: 'w41s', n: 'Sam', tier: 'staff', pinHash: 'x' });
      S.duties[S.site].off.deposit = true;
      delete S.duties[S.site].givenTo.deposit;
      SSApp.save(true);
    });
    // a staff view first: nothing written
    await go('#/home', 'staff');
    await page.evaluate(() => SSApp.dutiesGiven && SSApp.dutiesGiven());
    ok(!(await D()).g.deposit, '8. a staff view writes no record');
    await go('#/duties/all', 'owner');
    const d = await D();
    ok(d.g.deposit && d.g.deposit.id === 'w41s' && d.g.deposit.rid === 'old1' && !d.onList, '8. adopted on the owner screen: ' + JSON.stringify(d.g.deposit));
    ok(/given to Sam\)/.test(await text()), '8. says given to Sam');
  });

  await step('9', async () => {
    await go('#/independence', 'owner');
    let ind = flat(await page.evaluate(() => document.querySelector('main').textContent));
    ok(/given to someone[^·]*· Take the cash deposit[^·]*: Sam/.test(ind), '9. a working copy counts');
    await page.evaluate(() => { const S = SSApp.state(); S.handbook[S.site].rhythm = []; SSApp.save(true); });
    await go('#/independence', 'owner');
    ind = flat(await page.evaluate(() => document.querySelector('main').textContent));
    ok(/given to someone \(not yet\) · Only you/.test(ind), '9. a gone copy does not: ' + (ind.match(/.{0,10}given to someone.{0,40}/) || [''])[0]);
    // a staff device never re-makes it
    await go('#/duties', 'staff');
    ok((await D()).r.length === 0, '9. staff screen makes no copy');
  });

  ok(!errs.length, 'no page errors (' + errs.join(' | ') + ')');
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
