// What a whole practice year turned up (tests/year): things that only go wrong once a store has months of records.
// Run: node tests/year-run-test.js     (ROOT=/another/copy runs the same checks on that copy)
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const attempt = async (name, fn) => { try { await fn(); } catch (e) { ok(false, name + ': ' + String(e.message).split('\n')[0]); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  ctx.setDefaultTimeout(6000);
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => SSApp.allLoaded() && window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 30000 });
  const go = async (tier, hash) => { await page.evaluate(([t, hh]) => { SSApp.state().tier = t; SSApp.myRole = t; location.hash = hh; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();

  await attempt('long lists', async () => {
    const r = await page.evaluate(async () => {
      const rows = Array.from({ length: 2345 }, (_, i) => i), asked = [];
      // a server that never hands back more than 1,000 rows, like the real one
      const server = (bad) => () => ({ range: async (a, z) => { asked.push(a); return a === bad ? { data: null, error: { message: 'down' } } : { data: rows.slice(a, Math.min(z + 1, a + 1000)), error: null }; } });
      const all = await SSApp.allRows(server()), part = await SSApp.allRows(server(1000));
      return { n: all.data.length, last: all.data[2344], err: part.error && part.error.message, data: part.data, asked };
    });
    ok(r.n === 2345 && r.last === 2344, 'a list of 2,345 sales is read to the end, 1,000 at a time');
    ok(r.err === 'down' && r.data === null, 'when one page fails the whole read is an error, never a part of the total');
  });

  await attempt('full lists', async () => {
    const r = await page.evaluate(() => {
      const S = SSApp.state(), T = S.shifts; T.reports = [{ id: 'old', site: S.site, kind: 'repair', task: 'Repair: back door lock', by: 'Kayla', at: '2027-01-05T15:00:00Z', status: 'open' }];
      for (let i = 0; i < 70; i++) T.reports.unshift({ id: 'r' + i, site: S.site, task: 'Sweep', by: 'Kayla', at: '2027-02-05T15:00:00Z', status: 'handled' });
      SSApp.reportRepair('Loose shelf', 'Kids corner');
      return { n: T.reports.length, old: T.reports.some(x => x.id === 'old'), top: T.reports[0].task };
    });
    ok(r.old, 'a repair nobody has handled stays on the list however many newer ones come in');
    ok(r.n === 60 && /Loose shelf/.test(r.top), 'handled ones still make room: 60 are kept, newest first');
  });

  await attempt('photos', async () => {
    const r = await page.evaluate(async () => {
      const S = SSApp.state(), T = S.shifts, me = T.team[S.site].find(p => p.tier === 'staff'); T.reports = [];
      T.checks = {}; for (let d = 1; d <= 28; d++) { const day = '2027-01-' + String(d).padStart(2, '0'); T.checks['x|' + day] = Object.fromEntries([0, 1, 2].map(i => ['open' + i, { t: 'Step ' + i, by: me.n, at: day + 'T15:0' + i + ':00Z', photo: 'data:image/jpeg;base64,AAAA' }])); }
      for (let i = 0; i < 20; i++) T.reports.push({ id: 'p' + i, site: S.site, task: 'Sweep ' + i, by: me.n, at: '2027-01-' + String(28 - i).padStart(2, '0') + 'T15:00:00Z', status: i ? 'handled' : 'open', photo: 'data:image/jpeg;base64,AAAA' });
      S.tier = 'manager'; SSApp.myRole = 'manager'; location.hash = '#/checklists'; SSApp.route(); await new Promise(r => setTimeout(r, 400));
      const b = [...document.querySelectorAll('main button')].find(x => x.innerText.trim() === 'Mark handled'); b.click(); await new Promise(r => setTimeout(r, 200));
      const ticks = Object.values(T.checks).flatMap(x => Object.values(x));
      return { ticks: ticks.length, pics: ticks.filter(x => x.photo).length, newest: !!T.checks['x|2027-01-28'].open2.photo, mark: T.checks['x|2027-01-01'].open0.pic, reps: T.reports.length, rp: T.reports.filter(x => x.photo).length };
    });
    ok(r.ticks === 84 && r.pics === 30 && r.newest, 'every tick is kept, pictures only on the newest 30 (' + r.pics + ')');
    ok(r.mark === true, 'an older tick still says a photo was taken');
    ok(r.reps === 20 && r.rp === 12, 'handled reports keep their newest 12 pictures, and no report is lost');
    ok(/It had a photo/.test(await main()), 'a handled report whose picture is gone says so');
  });

  await attempt('cash training under another spelling', async () => {
    await page.evaluate(() => { const S = SSApp.state(), T = S.shifts; T.team[S.site] = [{ id: 'own', n: 'Pat', tier: 'owner' }, { id: 'k', n: SSApp.me(), tier: 'staff' }];
      S.till.trained = { [SSApp.me().split(' ')[0] + ' Reed']: '2027-01-02T15:00:00Z' }; if (!SSApp.samePerson(SSApp.me(), Object.keys(S.till.trained)[0])) { T.team[S.site][1].n = 'Kayla'; SSApp.me = () => 'Kayla'; S.till.trained = { 'Kayla Reed': '2027-01-02T15:00:00Z' }; } });
    const n = errs.length; await go('staff', '#/cashtrain');
    ok(errs.length === n && /passed on Jan 2/.test(await main()), 'the training page opens for someone whose mark is under a longer name');
  });

  await attempt('evenings', async () => {
    const r = await page.evaluate(() => { const A = SSApp, d = new Date(2027, 2, 31, 20, 6); return { eve: A.dayOf(d.toISOString()), plain: A.dayOf('2027-03-31'), none: A.dayOf(''), early: A.dayOf(new Date(2027, 2, 31, 0, 30).toISOString()) }; });
    ok(r.eve === '2027-03-31' && r.early === '2027-03-31' && r.plain === '2027-03-31' && r.none === '', 'a count closed Mar 31 at 8:06 PM belongs to Mar 31, whatever the day is in London');
  });

  await attempt('a count left half done', async () => {
    await page.evaluate(() => { const A = SSApp, S = A.state(), me = A.me(), d = new Date(); d.setDate(d.getDate() - 14); S.shifts.team[S.site] = [{ id: 'own', n: 'Pat', tier: 'owner' }, { id: 'k', n: me, tier: 'staff' }, { id: 't', n: 'Tara', tier: 'staff' }]; S.till.trained = { [me]: d.toISOString() };
      S.till.sites = S.till.sites || {}; const st = S.till.sites[S.site] = S.till.sites[S.site] || {}; st.sessions = [{ id: 'half', site: S.site, who: 'Tara', inAt: d.toISOString(), inTotal: 150, inWant: 150, events: [], sales: null, refunds: null }]; });
    await go('staff', '#/till');
    ok(/Tara never finished this count/.test(await main()), 'another clerk is told the old count was never finished');
    await page.locator('.leftopen').click(); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const S = SSApp.state(), x = S.till.sites[S.site].sessions[0]; return { left: !!x.left, by: x.leftBy === SSApp.me(), closed: !!x.closeAt, open: SSApp.tillOpenAny() }; });
    ok(r.left && r.by && !r.closed && !r.open, 'the old count is kept, marked as left, and no longer holds the drawer');
    ok(!/never finished this count/.test(await main()) && /Count/.test(await main()), 'the clerk can count today');
  });

  await attempt('a picked year lasts for its day', async () => {
    const r = await page.evaluate(() => { const A = SSApp, S = A.state(), y = new Date().getFullYear(); A.setYearPick('taxYear', y - 1); const now = A.yearPick('taxYear'); S.taxYearOn = A.addDays(A.isoDay(new Date()), -40); return { now, later: A.yearPick('taxYear'), y }; });
    ok(r.now === r.y - 1 && r.later === 0, 'last year stays picked today and is back to this year on a later day');
  });

  await attempt('money below zero', async () => {
    ok(await page.evaluate(() => SSApp.books.usd(-3689.4) === '-$3,689' && SSApp.books.usd(12.5) === '$13'), 'an amount below zero reads -$3,689');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
