// Run: NODE_PATH=/opt/node-tools/node_modules node tests/secasks-p10-test.js [screenshot folder]
// fixp10: the security read's asks on v453. Demo app on a phone (390 wide), store time America/Chicago, clock pinned to
// Sat Jan 2 2027, 11:04 AM there:
//   A. Give store credit (Return): a refund waiting for the same amount but another phone is not ticked as this
//      customer's ("A refund of $40.00 is waiting for someone else: is it this customer?"); a phone match is ticked
//   B. An ask the owner already answered is offered too: answered "refund given" (or yes) refuses the credit until
//      "This is a different return" is ticked (and then leaves that refund alone); answered otherwise, it is closed
//   C. A removed event keeps only what it was and its counts in "was": no sign-up names, contacts or "who runs it"
//   D. A brand-new store's shifts area with no team list: staff opening I need the owner get the form, and it sends
//   E. (source) the used-book day limit goes by the store's own time zone (secure.sql store_tz), else America/Chicago
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const done = () => {
  console.log(fails ? fails + ' FAILED' : 'All passed');
  process.exit(fails ? 1 : 0);
};

// E (source): usedin_keep's "today" is the store's own zone
{
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/secure.sql'), 'utf8');
  const body = (/create or replace function public\.usedin_keep\([\s\S]*?\nend \$\$;/.exec(sql) || [''])[0];
  ok(/site text\)/.test(body) && /tz constant text := public\.store_tz\(site\)/.test(body) && !/America\/Chicago/.test(body), 'E. usedin_keep uses store_tz, no fixed Chicago');
  ok(/function public\.store_tz\(p_site text\)[\s\S]*?phone_settings[\s\S]*?'America\/Chicago'/.test(sql), 'E. store_tz reads phone_settings.tz, falls back to Chicago');
  ok(/public\.usedin_keep\(was -> s, new\.data -> s, r, me, s\)/.test(sql), 'E. the save guard passes the location');
  ok(/'was', public\.event_was\(p\)/.test(sql) && !/'was', p\)/.test(sql), 'C. events_keep keeps only event_was in a mark');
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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/Chicago', hasTouch: true });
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
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-02T17:04:00Z') }); // 11:04 AM in Chicago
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
  const gift = () => page.evaluate(() => { const S = SSApp.state(); return ((S.gift || {})[S.site] || {}).cards || []; });
  const log = () => page.evaluate(() => { const S = SSApp.state(); return ((S.handbook || {})[S.site] || {}).awayLog || []; });
  const asks = () => page.evaluate(() => (SSApp.knowAsksAbout ? SSApp.knowAsksAbout(() => true) : []));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  await page.evaluate(() => {
    const S = SSApp.state();
    S.handbook = S.handbook || {};
    const hb = (S.handbook[S.site] = S.handbook[S.site] || {});
    hb.awayLog = [];
    hb.away = Object.assign(hb.away || {}, { lim: Object.assign({}, (hb.away || {}).lim, { refund: 100 }) });
    S.gift = S.gift || {};
    S.gift[S.site] = { set: {}, cards: [] };
    SSApp.save(true);
  });
  // a refund sent to the owner an hour ago; answer: the owner's reply, if any
  const sendRefund = (id, amt, phone, answer) =>
    page.evaluate(
      ([id, amt, phone, answer]) => {
        const S = SSApp.state(),
          q = 'A customer wants a refund or return: $' + amt.toFixed(2) + ' asked, over the limit. Not given yet. Customer: ' + phone;
        SSApp.ownerAsk(q, true, false, { quiet: true });
        const k = SSApp.knowMine().find(a => a.q === 'TODAY: ' + q);
        if (k && answer) Object.assign(k, { done: 'reply', reply: answer, repliedBy: 'Olive', repliedAt: new Date().toISOString(), ansRank: 4 });
        const at = new Date(Date.now() - 36e5).toISOString();
        S.handbook[S.site].awayLog.unshift({ id, at, sent: at, by: 'Dana', sit: 'refund', amt, lim: 25, ok: false, how: 'full', paid: 'card', phone, askId: k && k.id, seen: false });
        SSApp.save(true);
      },
      [id, amt, phone, answer || ''],
    );
  const credit = async (amt, phone) => {
    const f = page.locator('main details.gccredit');
    if (!(await f.evaluate(d => d.open))) await f.locator('summary').click();
    await f.getByLabel('Amount ($)').fill(amt);
    await f.getByLabel('Why').selectOption('return');
    await f.getByLabel('Note').fill('');
    await f.getByLabel('Phone (managers and the owner only)').fill(phone || '');
    await page.waitForTimeout(150);
    return f;
  };
  const give = async f => {
    await f.getByRole('button', { name: 'Give store credit' }).click();
    await page.waitForTimeout(400);
  };

  // ---------- A. same amount, another customer: asked, not ticked ----------
  await step('A', async () => {
    await sendRefund('wa', 40, '608-555-0142');
    await go('#/gift', 'manager');
    let f = await credit('40', '608-555-0199');
    const w = f.locator('.gcwaitline');
    const t = flat(await w.innerText());
    ok((await w.count()) === 1 && /A refund of \$40\.00 is waiting for someone else \(sent 10:0\d AM\): is it this customer\?/.test(t), 'A. same amount, other phone: its own words (' + t.slice(0, 90) + ')');
    ok(!(await w.locator('input[type=checkbox]').isChecked()), 'A. not ticked');
    await shot('secasks-p10-1-other');
    await give(f);
    const c1 = (await gift()).find(x => x.kind === 'credit' && x.amt === 40);
    const wa = (await log()).find(x => x.id === 'wa');
    const a = (await asks()).find(x => x.id === wa.askId);
    ok(c1 && !wa.gc && a && !a.done, "A. given, and the other customer's refund still waits");
    f = await credit('12', '(608) 555-0142');
    const w2 = f.locator('.gcwaitline');
    ok(/A \$40\.00 refund for this customer is waiting for the owner/.test(flat(await w2.innerText())) && (await w2.locator('input[type=checkbox]').isChecked()), 'A. phone match: this customer\'s, ticked');
    ok(!(await f.locator('.gcwaitother').count()), 'A. phone match: not the "someone else" words');
  });

  // ---------- B. an answered ask ----------
  await step('B', async () => {
    await sendRefund('wb', 30, '608-555-0177', 'Yes, refund given to their card.');
    await sendRefund('wc', 22, '608-555-0188', 'No refund. Offer store credit instead.');
    await go('#/gift', 'manager');
    let f = await credit('30', '608-555-0177');
    const g = f.locator('.gcwaitgave');
    const t = flat(await g.innerText());
    ok((await g.count()) === 1 && /A \$30\.00 refund for this customer was already answered/.test(t) && /The owner answered: "Yes, refund given to their card\."/.test(t) && /no store credit on top of it/.test(t), 'B. answered "refund given": warned (' + t.slice(0, 120) + ')');
    const diff = g.locator('input[type=checkbox]');
    ok(!(await diff.isChecked()) && /This is a different return/.test(t), 'B. "This is a different return" is there, not ticked');
    await shot('secasks-p10-2-given');
    const n0 = (await gift()).length;
    await give(f);
    ok((await gift()).length === n0, 'B. refused: no store credit given on top of the refund');
    await diff.check();
    await give(f);
    const c1 = (await gift()).find(x => x.kind === 'credit' && x.amt === 30);
    const wb = (await log()).find(x => x.id === 'wb');
    ok(c1 && !wb.gc, 'B. ticked "different return": given, and the answered refund is left as it was');
    // answered, not as given: offered for closing, ticked on a phone match
    await go('#/gift', 'manager');
    f = await credit('22', '608-555-0188');
    const w = f.locator('.gcwaitline');
    const t2 = flat(await w.innerText());
    ok(/A \$22\.00 refund for this customer was answered/.test(t2) && /No refund\. Offer store credit instead\./.test(t2) && (await w.locator('input[type=checkbox]').isChecked()), 'B. answered otherwise: offered for closing, ticked (' + t2.slice(0, 100) + ')');
    await give(f);
    const c2 = (await gift()).find(x => x.kind === 'credit' && x.amt === 22);
    const wc = (await log()).find(x => x.id === 'wc');
    ok(c2 && wc.gc === c2.no, 'B. the answered refund is closed: given as store credit ' + (c2 && c2.no));
    f = await credit('22', '608-555-0188');
    ok(!(await f.locator('.gcwaitline, .gcwaitgave').count()), 'B. once closed it is not offered again');
  });

  // ---------- C. a removed event ----------
  await step('C', async () => {
    const id = await page.evaluate(() => {
      const S = SSApp.state();
      S.events = S.events || [];
      const e = { id: 'evx', site: S.site, plan: true, title: 'Poetry night', kind: 'reading', date: '2027-01-20', start: '18:00', run: 'Lee', by: 'Max', note: 'Call Ann back', cap: 20, people: 0, signups: [{ id: 'sx1', n: 'Ann', qty: 1 }, { id: 'sx2', n: 'Bo', qty: 2 }], walk: [{ id: 'wx1', n: 'Mo', qty: 1 }] };
      S.events.push(e);
      SSApp.save(true);
      return e.id;
    });
    await go('#/events/' + id, 'manager');
    const d = page.locator('main details.evedit');
    await d.locator('summary').click();
    await d.getByRole('button', { name: 'Remove this event' }).click();
    await page.waitForTimeout(500);
    const e = await page.evaluate(() => SSApp.state().events.find(x => x.id === 'evx'));
    ok(e && e.gone && e.gone.by && !e.site, 'C. removed: a mark with who and when');
    ok(e && JSON.stringify(e.was) === JSON.stringify({ id: 'evx', title: 'Poetry night', date: '2027-01-20', kind: 'reading', people: 0, cap: 20, nSign: 2, nWalk: 1 }), 'C. "was" keeps what it was and its counts: ' + JSON.stringify(e && e.was));
    ok(e && !/Ann|Bo\b|Mo\b|Lee|Call/.test(JSON.stringify(e)), 'C. no names, notes or who runs it');
  });

  // ---------- D. a brand-new store: no team list yet ----------
  await step('D', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts = { v: 1, openNote: {} }; // as the server can send it before the owner adds anyone on Team
      SSApp.save(true);
    });
    const e0 = errs.length;
    await go('#/needowner', 'staff');
    const q = page.getByLabel('What do you need the owner for?');
    ok((await q.count()) === 1 && errs.length === e0, 'D. staff get the I need the owner form' + (errs.length > e0 ? ' (' + errs.slice(e0).join(' | ') + ')' : ''));
    await shot('secasks-p10-3-newstore');
    await q.fill('Where is the spare key for the back door?');
    await page.getByRole('button', { name: 'Send to the owner' }).click();
    await page.waitForTimeout(500);
    ok((await asks()).some(a => /spare key for the back door/.test(a.q)), "D. it's sent to the owner");
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  done();
})();
