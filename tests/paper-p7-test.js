// Run: node tests/paper-p7-test.js [screenshot folder]
// Pass 7 (p17, a new owner typing in a shoebox of old paper gift certificates): app/gift.js, app/referee.js,
// app/handoff.js. Demo app, clock pinned to Fri Jan 1 2027, 11 AM:
//   A. rules: "#088", "88", "GC 88" are one number; number order; a card removed as typed by mistake counts nowhere
//   B. the same paper number typed another way is refused, with the card shown; a spent-to-$0 card counts too
//   C. same name and amount asks "Add anyway?"; the same number on the other kind asks too
//   D. original amount and "Expires (as written)" in the card's header and history
//   E. "Typed by mistake: remove" (managers and the owner, never-used paper cards): off the list and the total, kept in
//      a fold and the history; Undo puts it back
//   F. the card page's back link survives a lesson opened from it
//   G. #/giftlist links to typing in a paper card; "By number" order
//   H. Store rules: the new rule's typing is kept, Save sits under the box, "Tell the team ›" posts a Note for next shift
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
const G = require(path.join(ROOT, 'app', 'gift.js'));
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};

// A. rules
{
  ok(G.noKey('#088') === '88' && G.noKey('0117') === '117' && G.noKey('GC 88') === '88' && G.noKey('sc-055') === '55', 'A. one number however it is written');
  ok(G.noKey('GC-4821-7305') === '48217305' && G.noKey('000') === '0' && G.noKey('GCX1') === 'GCX1', 'A. app numbers and odd ones');
  const order = ['171', '055', 'Ellie', '101', '88', 'GC-1000-2000']
    .map(no => ({ no }))
    .sort(G.byNo)
    .map(c => c.no);
  ok(order.join() === '055,88,101,171,GC-1000-2000,Ellie', 'A. numbers as numbers, then the others (' + order.join() + ')');
  const rm = { amt: 40, day: '2026-12-01', hist: [{ id: 'x1', amt: -40, day: '2027-01-01', mistake: true }] };
  ok(!!G.removedLine(rm) && G.owed([rm]).n === 0 && G.owedOn([rm], '2026-12-31').sum === 0, 'A. removed: not owed now, nor at an old month end');
  ok(G.dayAct([rm], '2027-01-01').used === 0, 'A. a removal is not a use');
  const back = { amt: 40, day: '2026-12-01', hist: rm.hist.concat([{ id: 'x2', amt: 40, day: '2027-01-01', unmistake: 'x1' }]) };
  ok(!G.removedLine(back) && G.owed([back]).sum === 40 && G.dayAct([back], '2027-01-01').used === 0, 'A. Undo puts it back (not a use either)');
}

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no Playwright)');
    return done();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => {
    const u = new URL(rt.request().url());
    let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q);
    if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' });
  });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage();
  const errs = [];
  page.on('pageerror', x => errs.push(x.message));
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-01T11:00:00') });
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n')[0]);
    }
  };
  const go = async (hash, tier) => {
    await page.evaluate(
      ([hs, t]) => {
        if (t) SSApp.state().tier = t;
        SSApp.save(true);
        location.hash = '#/x';
        location.hash = hs;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(600);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const txt = async () => flat(await page.locator('main').innerText());
  const gift = () => page.evaluate(() => { const S = SSApp.state(); return ((S.gift || {})[S.site] || {}).cards || []; });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    SSShifts.ensure();
    const S = SSApp.state();
    if (S.gift) delete S.gift[S.site];
    SSApp.save(true);
  });
  // one paper card typed in through the form
  const paper = async o => {
    const f = page.locator('main details.gcpaper');
    if (!(await f.evaluate(d => d.open))) await f.locator('summary').click();
    await f.getByLabel('Kind').selectOption(o.kind || 'gift');
    await f.getByLabel('Number on it').fill(o.no || '');
    await f.getByLabel('Name on it').fill(o.who || '');
    await f.getByLabel('Amount left ($)').fill(String(o.amt));
    await f.getByLabel('Original amount ($)').fill(o.orig ? String(o.orig) : '');
    await f.getByLabel('Date on the card').fill(o.day || '');
    await f.getByLabel('Expires (as written)').fill(o.exp || '');
    await f.getByRole('button', { name: 'Save the paper card' }).click();
    await page.waitForTimeout(400);
  };

  await step('B', async () => {
    await go('#/gift', 'manager');
    await paper({ no: '088', who: 'Walt Example', amt: 40, day: '2016-03-02' });
    await paper({ no: '117', who: 'Tom Sample', amt: 50, day: '2022-12-15' });
    let g = await gift();
    ok(g.length === 2, 'B. two paper cards typed in (' + g.length + ')');
    const t117 = g.find(x => x.no === '117');
    await page.evaluate(id => {
      const S = SSApp.state(),
        c = S.gift[S.site].cards.find(x => x.id === id);
      c.hist.push({ id: 'guse', at: new Date().toISOString(), day: '2026-06-01', amt: -50, by: 'Owner' });
      SSApp.save(true);
    }, t117.id);
    await go('#/gift', 'manager');
    await paper({ no: '88', who: 'Walt Example', amt: 40, day: '2016-03-02' });
    let t = await txt();
    ok((await gift()).length === 2 && /Already on the list: #088 · Walt E\. · \$40\.00 left\. Not saved, so it can’t be spent twice\./.test(t), 'B. "88" refused: "#088" is on the list, shown with name and balance');
    ok((await page.locator('main .gcpaperdup a', { hasText: 'Open it' }).getAttribute('href')) === '#/gift/' + g.find(x => x.no === '088').id, 'B. with a link to that card');
    await shot('paper-1-dup');
    await paper({ no: '#0117', who: 'Tom Sample', amt: 50, day: '2022-12-15' });
    t = await txt();
    ok((await gift()).length === 2 && /Already on the list: #117 · Tom S\. · \$0\.00 left/.test(t), 'B. "#0117" refused: "117" (spent to $0) is on the list');
  });

  await step('C', async () => {
    await go('#/gift', 'manager');
    await paper({ who: 'walt example', amt: 40, day: '2016-03-02' });
    let t = await txt();
    ok((await gift()).length === 2 && /Looks like the same card as #088 · Walt E\. · \$40\.00 left\. Add anyway\?/.test(t), 'C. same name, amount and date: asks first, nothing saved yet');
    await page.getByRole('button', { name: 'Add anyway' }).click();
    await page.waitForTimeout(400);
    ok((await gift()).length === 3, 'C. Add anyway saves it');
    await go('#/gift', 'manager');
    await paper({ kind: 'credit', no: '117', amt: 10, day: '2026-09-01' });
    t = await txt();
    ok((await gift()).length === 3 && /Looks like the same card as #117/.test(t), 'C. the same number on a store credit slip asks (another kind may be another paper)');
    await page.getByRole('button', { name: 'Add anyway' }).click();
    await page.waitForTimeout(400);
    ok((await gift()).length === 4, 'C. and saves on Add anyway');
  });

  let pid = '';
  await step('D', async () => {
    await go('#/gift', 'manager');
    await paper({ no: '201', who: 'Pat Example', amt: 50, orig: 100, day: '2024-05-10', exp: 'Dec 2027' });
    const c0 = (await gift()).find(x => x.no === '201');
    pid = c0 && c0.id;
    ok(c0 && c0.amt === 50 && c0.orig === 100 && c0.exp === 'Dec 2027', 'D. original amount and expiry kept as written');
    await go('#/giftlist', 'owner');
    await page.locator('main .gcowed a.item', { hasText: '201 ·' }).click();
    await page.waitForTimeout(500);
    const t = await txt();
    ok(/started \$100\.00, \$50\.00 left when typed in · dated May 10, 2024/.test(t), 'D. header: started $100, $50 left when typed in');
    ok(/Paper card typed in · [^·]+ · started \$100\.00, \$50\.00 left when typed in · dated May 10, 2024 · expires \(as written\): Dec 2027/.test(t), 'D. history says the same, with the card date (fixp8) and the expiry');
  });

  await step('F', async () => {
    // from the list to the card (D), then a lesson, then the browser's Back
    ok(/← Every card and store credit/.test(await txt()), 'F. from the list: the back link goes to the list');
    await page.evaluate(() => (location.hash = '#/lesson/drawer'));
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForTimeout(600);
    const L = await page.locator('main a', { hasText: '← ' }).evaluateAll(as => as.map(x => x.getAttribute('href') + ' ' + x.textContent));
    ok(L.includes('#/giftlist ← Every card and store credit') && !L.some(x => /lesson/.test(x)), 'F. after a lesson and Back, still back to the list (' + L.join(' | ') + ')');
  });

  await step('E', async () => {
    const before = await page.evaluate(() => SSGift.owed(SSApp.state().gift[SSApp.state().site].cards).sum);
    await go('#/gift/' + pid, 'staff');
    ok(!(await page.locator('main .gcmistake').count()), 'E. front desk: no remove');
    await go('#/giftlist', 'owner');
    await page.locator('main .gcowed a.item', { hasText: '201 ·' }).click();
    await page.waitForTimeout(500);
    await page.locator('main .gcmistake').click();
    await page.waitForTimeout(500);
    let t = await txt();
    const after = await page.evaluate(() => SSGift.owed(SSApp.state().gift[SSApp.state().site].cards).sum);
    ok((await page.evaluate(() => location.hash)) === '#/giftlist' && after === before - 50, 'E. removed: back on the list, owed $50 less (' + before + ' → ' + after + ')');
    ok(/Removed: typed by mistake \(1\)/.test(t) && !(await page.locator('main .gcowed a.item', { hasText: '201 ·' }).count()), 'E. off the list, in the "Removed: typed by mistake" fold');
    const c1 = (await gift()).find(x => x.id === pid);
    ok(c1 && c1.hist.some(x => x.mistake && /Removed: typed by mistake by/.test(x.note)), 'E. the card is kept, with the removal in its history');
    await shot('paper-2-removed');
    await page.locator('.toast button', { hasText: 'Undo' }).first().click();
    await page.waitForTimeout(500);
    const back = await page.evaluate(() => SSGift.owed(SSApp.state().gift[SSApp.state().site].cards).sum);
    ok(back === before && !/Removed: typed by mistake/.test(await txt()), 'E. Undo puts it back');
    const used = (await gift()).find(x => x.no === '117' && x.kind === 'gift');
    await go('#/gift/' + used.id, 'owner');
    ok(!(await page.locator('main .gcmistake').count()), 'E. a card with a use has no remove');
  });

  await step('G', async () => {
    await go('#/giftlist', 'owner');
    const a = page.locator('main .gcowed a', { hasText: 'Type in an old paper card' });
    ok((await a.getAttribute('href')) === '#/gift/paper', 'G. the list links to typing in a paper card');
    await a.click();
    await page.waitForTimeout(600);
    ok(await page.locator('main details.gcpaper').evaluate(d => d.open), 'G. it opens the paper card form');
    await go('#/giftlist', 'owner');
    let order = await page.locator('main .gcowed a.item b').allInnerTexts();
    ok(/^088/.test(order[0]), 'G. oldest first (' + order.join(' | ') + ')');
    await page.getByRole('button', { name: 'By number' }).click();
    await page.waitForTimeout(400);
    order = (await page.locator('main .gcowed a.item b').allInnerTexts()).map(x => x.split(' ·')[0]);
    ok(/^088,117,201,GC-\d{4}-\d{4}$/.test(order.join()), 'G. by number: 88, 117, 201, then the app’s long numbers (' + order.join() + ')');
  });

  await step('H', async () => {
    await go('#/rules', 'owner');
    const f = page.locator('main details.ownrule form');
    const box = f.locator('textarea[name="rule"]');
    const words = 'Look up every paper gift card in the app before taking it.';
    await box.fill(words);
    const saveFirst = await f.evaluate(fm => {
      const ta = fm.querySelector('textarea[name="rule"]'),
        btn = fm.querySelector('button[type="submit"]'),
        fold = fm.querySelector('details.rulewhy');
      return !!(btn && ta.compareDocumentPosition(btn) & 4 && btn.compareDocumentPosition(fold) & 4);
    });
    ok(saveFirst, 'H. Save sits right under the rule box, above the optional fold');
    await go('#/home', 'owner');
    await go('#/rules', 'owner');
    ok((await page.locator('main details.ownrule textarea[name="rule"]').inputValue()) === words, 'H. the typed rule is still there after leaving the page');
    await page.locator('main details.ownrule button[type="submit"]').first().click();
    await page.waitForTimeout(600);
    const card = page.locator('main .rulecard', { hasText: words }),
      tell = card.locator('.ruletellbtn');
    ok((await tell.count()) === 1 && /Tell the team/.test(await tell.innerText()), 'H. "Tell the team ›" after the save');
    ok((await page.locator('main details.ownrule textarea[name="rule"]').inputValue()) === '', 'H. the draft is gone once saved');
    await tell.click();
    await page.waitForTimeout(400);
    const n = await page.evaluate(() => (SSApp.state().handoff || [])[0]);
    ok(n && n.rule === words, 'H. posted as a Note for next shift ("New store rule: …")');
    // fixp8 (p17): the card then says it was told (the button stays, to tell them again after a change)
    ok(/✓ Told the team/.test(await card.locator('.ruletell').innerText()), 'H. "✓ Told the team" after the tap');
    await shot('paper-3-rule');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
