// Run: node tests/choose-test.js [screenshot folder]
// "Choosing what to do" lessons and counter-rules (choose-data.js, the card and the hourly slider in basics.js), Dec 22 2026.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view') && window.SSBasicsData.lessons.myweek);
  const view = async (tier, hash) => {
    await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash });
    await page.waitForTimeout(400);
  };
  const txt = () => page.locator('main').innerText();

  const d = await page.evaluate(() => { const B = window.SSBasicsData, E = window.SSEvidence, LD = window.SSLearnData, ids = ['whofor', 'myweek', 'neighbors', 'circles', 'paidfirst', 'slowmonth', 'lettinggo', 'lookback', 'howlong', 'realnumber', 'adviser', 'cooldown', 'staffmissing', 'whodoes', 'struggling', 'kidsbusy', 'kidsalone', 'custbroke', 'smalllosses'];
    return { counters: ids.concat('pivot').every(i => B.lessons[i].counter.every(c => c.length === 2 && c[0] && c[1])),
      extras: ids.every(i => LD['lesson:' + i] && LD['lesson:' + i].exec && LD['lesson:' + i].simple), compare: B.learnAt.compare, near: ['events', 'social'].map(v => B.learnAt[v]),
      levels: ids.map(i => E.backing('lesson:' + i, { ev: B.lessons[i].ev, ch: 'choose' })).map(x => x.level + (x.unchecked.length ? '!' : '')) }; });
  ok(d.counters, 'the new lessons and "Keep going, fix it" carry a counter-rule with something to do instead');
  ok(d.extras, 'they have quick tips and simple steps');
  ok(['compare', 'pivot', 'whofor', 'myweek'].every(i => d.compare.includes(i)), 'they join How you compare without pushing out its lessons');
  ok(d.near.every(a => a.includes('neighbors') && a.length > 1), 'the local businesses lesson joins Events and Social posts next to their own lessons');
  ok(d.levels.every(l => !/!|none/.test(l)), 'every source is a graded record: ' + d.levels.join(' '));

  for (const id of ['whofor', 'myweek', 'pivot', 'neighbors', 'circles', 'paidfirst', 'slowmonth', 'lettinggo', 'lookback', 'howlong', 'realnumber', 'adviser', 'cooldown', 'staffmissing', 'whodoes', 'struggling', 'kidsbusy', 'kidsalone', 'custbroke', 'smalllosses']) {
    await view('owner', '#/lesson/' + id);
    ok(await page.locator('.bas-counter').isVisible(), id + ': the counter-rule shows without opening anything');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ': fits a phone');
    await page.screenshot({ path: path.join(OUT, 'choose-' + id + '.png'), fullPage: true });
  }

  // counter-rules-data.js gives every other lesson one
  const c = await page.evaluate(() => { const words = s => s.trim().split(/\s+/).length, all = Object.values(window.SSBasicsData.lessons);
    return { total: all.length, none: all.filter(l => !(l.counter && l.counter.length)).map(l => l.id),
      bad: all.filter(l => (l.counter || []).some(p => p.length !== 2 || !p[0] || !p[1] || words(p[0]) > 18 || words(p[1]) > 32 || /\u2014/.test(p.join(''))) || (l.firm && /\u2014/.test(l.firm))).map(l => l.id),
      safety: ['neighbors', 'circles', 'lettinggo', 'staffmissing', 'struggling', 'chemicals', 'adult18', 'salestax', 'emergplan', 'shooter', 'caught'].filter(i => !window.SSBasicsData.lessons[i].firm) }; });
  ok(!c.none.length, 'all ' + c.total + ' lessons carry a counter-rule ' + c.none.join(' '));
  ok(!c.bad.length, 'every counter-rule is short and has something to do instead ' + c.bad.join(' '));
  ok(!c.safety.length, 'law and safety lessons name the part that never bends ' + c.safety.join(' '));
  for (const id of ['neighbors', 'chemicals', 'disclose', 'cash']) {
    await view('owner', '#/lesson/' + id);
    ok(await page.locator('.bas-counter .bas-firm').isVisible(), id + ': the firm part shows on the card');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ': fits a phone');
    await page.locator('.bas-counter').screenshot({ path: path.join(OUT, 'counter-' + id + '.png') });
  }
  await page.evaluate(() => { const l = window.SSBasicsData.lessons.structure; l.counter = l.firm = undefined; });
  await view('owner', '#/lesson/structure');
  ok(await page.locator('.bas-counter').count() === 0, 'a lesson without one shows no empty card');

  await view('owner', '#/lesson/myweek');
  await page.evaluate(() => document.querySelectorAll('main details').forEach(x => (x.open = true)));
  let t = await txt();
  ok(/\$11\.54/.test(t) && /\$28\.85/.test(t) && /The second one pays you more/.test(t), 'hourly slider: $24,000 at 40 hr = $11.54, $9,000 at 6 hr = $28.85');
  await page.locator('.bas-calc input[type=range]').nth(3).evaluate(e => { e.value = 40; e.dispatchEvent(new Event('input')); });
  t = await txt();
  ok(/\$4\.33/.test(t) && /The first one pays you more/.test(t), 'moving the hours changes the answer');
  await page.locator('.bas-calc').screenshot({ path: path.join(OUT, 'choose-slider.png') });

  // the region layer adds the Midwest example; the plain version leaves it out
  const region = await page.evaluate(() => { const R = window.SSRegion, was = R.current();
    const read = id => { R.set(id); return JSON.stringify(window.SSBasicsData.lessons.neighbors.deep.find(d => d.t === 'Your region')); };
    const o = { mid: read('midwest'), plain: read('neutral') }; R.set(was); return o; });
  ok(/Small-town Midwest, as an example/.test(region.mid) && /Antigo, Wisconsin/.test(region.mid) && !/Midwest|Antigo/.test(region.plain), 'the Midwest example comes from the region layer only');
  // the hard side of a small town: behavior only, and no town named next to what an owner has heard
  const hard = await page.evaluate(() => { const R = window.SSRegion, was = R.current(); R.set('midwest'); const s = JSON.stringify(R.REGIONS.midwest.lessons.circles); R.set(was); return s; });
  ok(/Seen first-hand/.test(hard) && /not checked/.test(hard) && !/Antigo|\b(women|men|ladies|narciss\w*)\b/i.test(hard), 'what owners saw and what they heard stay apart, with no town or kind of person blamed');
  ok(await page.evaluate(() => !/undefined/.test(JSON.stringify(['neighbors', 'circles'].map(i => window.SSBasicsData.lessons[i].deep)))), 'every source in the town lessons names how strong it is');
  await view('staff', '#/lesson/neighbors');
  t = await txt();
  ok(/name a local shop/.test(t) && !/Write down five local owners/.test(t), 'staff get their own part of the local businesses lesson, not the steps');
  await view('staff', '#/lesson/myweek');
  ok(await page.locator('.bas-counter, .bas-calc').count() === 0, 'staff see only why it matters, not the owner\'s part');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
