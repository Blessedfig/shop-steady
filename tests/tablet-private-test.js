// On the store tablet signed in as the owner, screens go by who tapped in, not by the login: a clerk sees no pay on the
// calendar and none of the team's private posts, a manager sees no owner-only post, and one manager's meeting talk is
// never shown to another. (heard.js, plancal.js, meetings.js with "Who's working?")
// Run: node tests/tablet-private-test.js [screenshot folder]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.clock.install();
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 15000 });
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });
  const go = async (hash, wait) => { await page.evaluate(hs => { SSApp.state().tier = 'owner'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(wait || 900); };
  const main = () => page.locator('main').innerText();
  const lastToast = () => page.locator('.toast').last().innerText().catch(() => '');
  const pad = async pin => { for (const k of pin) await page.locator('main .pinkeys button[aria-label="' + k + '"]').tap(); await page.locator('main .pinkeys button[aria-label="Enter"]').tap(); await page.waitForTimeout(500); };
  const who = () => page.evaluate(() => (SSApp.state().kioskWho || {}).n || null);
  const tile = n => page.locator('main .whotile', { hasText: n }).first();
  const ids = await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site]; return Object.fromEntries(t.map(p => [p.n.split(' ')[0], p.id])); });

  // store mode on, nobody clocked in, nobody tapped in; Sam works today
  await page.evaluate(() => { const S = SSApp.state(); localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk'); S.kioskWho = null;
    (S.shifts.punches[S.site] || []).forEach(p => { if (!p.out) p.out = p.in; });
    const d = SSApp.isoDay(new Date()), sch = S.shifts.sched[S.site] = S.shifts.sched[S.site] || [];
    S.shifts.sched[S.site] = sch.filter(s => s.date !== d); S.shifts.sched[S.site].push({ id: 'w6', date: d, start: '09:00', end: '17:00', who: 'Sam (sample)' }); SSApp.save(true); });

  await page.evaluate(() => {
    const S = SSApp.state();
    S.tier = 'owner';
    S.mods[S.site] = Object.assign({}, S.mods[S.site], { meetings: { on: true, tiers: ['manager', 'owner'] } });
    S.shifts.team[S.site].push({ id: 'm2', n: 'Morgan Two', tier: 'manager' });
    SSApp.save(true);
  });
  const as = async (id, hash) => {
    await page.evaluate(([id, hash]) => {
      const S = SSApp.state(), p = S.shifts.team[S.site].find(x => x.id === id);
      S.kioskWho = p ? { n: p.n, id: p.id, at: Date.now() } : null;
      S.tier = 'owner'; SSApp.save(true); location.hash = '#/clock'; location.hash = hash; SSApp.route();
    }, [id, hash]);
    await page.waitForTimeout(900);
    return main();
  };
  const people = await page.evaluate(() => { const S = SSApp.state(), t = S.shifts.team[S.site]; return { staff: t.find(p => p.tier === 'staff').id, mgr: t.find(p => p.tier === 'manager' && p.id !== 'm2').id, owner: (t.find(p => p.tier === 'owner') || {}).id }; });
  const tiers = async id => { await as(id, '#/clock'); return page.evaluate(() => SSApp.tierHere()); };
  ok(await tiers(people.staff) === 'staff' && await tiers(people.mgr) === 'manager' && await tiers('nobody') === 'staff', 'the level is the tapped-in person\'s, and nobody tapped in counts as front desk');
  let c = await as(people.staff, '#/calendar');
  ok(/What.s coming up/.test(c) && !/full cost|\$\d/.test(c), 'a clerk on the owner\'s tablet: calendar without the pay totals');
  c = await as(people.mgr, '#/calendar');
  ok(/Master calendar/.test(c) && /full cost/.test(c), 'a manager tapped in: the full calendar');
  const inbox = id => as(id, '#/teamvoice').then(() => page.evaluate(() => document.querySelector('main').textContent));
  await inbox(people.mgr); // makes the sample posts
  const priv = 'The manager shouts at people';
  await page.evaluate(said => { const S = SSApp.state(); S.voice.heard.push({ id: 'zz1', site: S.site, day: SSApp.isoDay(new Date()), kind: 'gripe', topic: 'other', said, to: 'owner', guess: {}, by: '', status: 'open', thread: [] }); SSApp.save(true); }, priv);
  ok(!(await inbox(people.staff)).includes(priv), 'a clerk does not see an owner-only post');
  ok(!(await inbox(people.mgr)).includes(priv), 'nor does a manager');
  if (people.owner) ok((await inbox(people.owner)).includes(priv), 'the owner does');
  // a talk one manager started
  await as(people.mgr, '#/meetings');
  await page.locator('main button.item').first().tap(); await page.waitForTimeout(300);
  const mine = await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('shop-steady-meeting-draft')));
  ok(mine.length === 1, 'a talk is under way: ' + mine.length);
  const front = await as('m2', '#/meetings');
  await page.evaluate(() => 0);
  const a2 = await as(people.mgr, '#/meetings');
  ok(front !== a2 && (await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('shop-steady-meeting-draft')).length)) === 1, 'the other manager gets a clean start, and the first gets theirs back');
  // private words are not left on the tablet when it locks
  await as(people.staff, '#/teamvoice');
  const box = page.locator('main textarea').first();
  if (await box.count()) { await box.fill('something private'); await page.clock.fastForward(6 * 60000); await page.waitForTimeout(300); }
  ok(!(await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))).includes('something private'), 'the auto-lock leaves no private words on the tablet');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
