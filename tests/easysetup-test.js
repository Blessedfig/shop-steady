// Run: node tests/easysetup-test.js [screenshot folder]
// Set it up for me (app/easysetup.js), Finish setup in a store we set up (golive.js), and the wider OK list (okay.js).
//   A. rules: only what fits the store is offered, "your call" rules start unticked, holidays land on the right days
//   B. one tap fills the blanks, an owner's own answers are kept, Undo puts everything back
//   C. a store we set up is never sent to Supabase, GitHub, Shopify's developer site or an AI key, and has no tax
//      rate until the owner types one
//   D. the OK list: "OK the sure ones" takes only the sure ones, never a likely double, and customer orders show there
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '',
  APP = 'https://shop.test/shop-steady/app/';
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

// ---------- A. the pure rules ----------
global.window = {};
require('../app/referee-data.js');
require('../app/easysetup.js');
const E = global.window.SSEasySetup,
  RULES = global.window.SSReferee.RULES;
{
  const wi = E.ruleList(RULES, [], {}, { books: true, state: 'WI' }),
    oh = E.ruleList(RULES, [], {}, { books: false, state: 'OH' });
  ok(wi.length === RULES.length, 'A. a Wisconsin bookstore is offered every rule');
  ok(
    !oh.some(r => /\bbooks?\b|ISBN|Wisconsin/i.test(JSON.stringify(r))),
    'A. a shop in Ohio gets no book rule and no Wisconsin rule',
  );
  ok(
    E.YOUR_CALL.every(id => RULES.some(r => r[0] === id)),
    'A. every "your call" rule exists',
  );
  ok(
    E.YOUR_CALL.every(id => !(wi.find(r => r.sid === id) || {}).on) && wi.filter(r => r.on).length > 20,
    'A. rules that depend on the store start unticked',
  );
  ok(
    !E.ruleList(RULES, ['late'], { phone: true }, { books: true, state: 'WI' }).some(r =>
      ['late', 'phone'].includes(r.sid),
    ),
    'A. rules already kept or skipped are not offered again',
  );
  const d = E.closedDays('2026-12-24')
    .map(x => x[0])
    .join();
  ok(d === '2026-12-25,2027-01-01,2027-11-25', 'A. next closed days: ' + d);
  ok(E.closedDays('2026-06-01')[0][0] === '2026-11-26', 'A. Thanksgiving 2026 is November 26');
  const w = E.weekOf(['tue'], '09:00', '17:00');
  ok(w.tue.join() === '09:00,17:00' && w.mon === null && Object.keys(w).length === 7, 'A. days not picked are closed');
}
delete global.window;

(async () => {
  const b = await chromium.launch();
  const open = async (vp, url, before) => {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    await ctx.route('https://shop.test/**', r => {
      let p = new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '');
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const p = await ctx.newPage();
    p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message));
    if (before) await p.addInitScript(before);
    await p.goto(url);
    for (
      let i = 0;
      i < 300 && !(await p.evaluate(() => !!(window.SSApp && SSApp.VIEWS && SSApp.VIEWS.easysetup)).catch(() => false));
      i++
    )
      await p.waitForTimeout(50);
    await p.waitForTimeout(500);
    p.go = async (hash, tier) => {
      await p.evaluate(
        o => {
          SSApp.state().tier = o.tier;
          SSApp.save(true);
          if (location.hash === o.hash) SSApp.route();
          else location.hash = o.hash;
        },
        { hash, tier: tier || 'owner' },
      );
      await p.waitForTimeout(450);
      return p.locator('main').innerText();
    };
    p.tap = async t => {
      await p.locator('main button', { hasText: t }).first().click();
      await p.waitForTimeout(450);
      return p.locator('main').innerText();
    };
    p.shot = async n => OUT && p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
    return p;
  };

  for (const [tag, vp] of [
    ['phone', { width: 390, height: 844 }],
    ['desktop', { width: 1280, height: 900 }],
  ]) {
    const p = await open(vp, APP + '?demo');
    // ---------- B ----------
    let t = await p.go('#/easysetup', 'manager');
    ok(!/Set it all up/.test(t), tag + ' B. a manager can’t run it');
    await p.evaluate(() => {
      const s = SSApp.state();
      s.handbook = {};
      s.posguide = undefined;
      delete s.shifts.closed;
      delete (s.setup[s.site] || {}).way;
      delete SSApp.peopleData().margin.taxPct;
      const f = s.facts && s.facts.facts;
      if (f && f[s.site]) delete f[s.site]['hours.week'];
      SSApp.save(true);
    });
    await p.evaluate(() => SSApp.facts.set('hours.week', null));
    t = await p.go('#/easysetup');
    await p.shot('easysetup-' + tag);
    ok(
      /Two quick answers/.test(t) && /We already connected these/.test(t) && /Only you can do these/.test(t),
      tag + ' B. asks two things, shows what is connected and what is the owner’s',
    );
    ok(!/supabase|github|api key|secret/i.test(t), tag + ' B. no setup jargon');
    await p.tap('Set it all up');
    ok(
      await p.evaluate(() => !(SSApp.state().handbook[SSApp.state().site].rules || []).length),
      tag + ' B. without a tax rate nothing is set',
    );
    await p.fill('main input[type=number]', '7.25');
    for (const d of ['Tue', 'Wed', 'Thu', 'Fri', 'Sat']) await p.locator('.easyday', { hasText: d }).click();
    await p.fill('main input[aria-label="Opens"]', '10:00');
    await p.fill('main input[aria-label="Closes"]', '18:00');
    t = await p.tap('Set it all up');
    const got = await p.evaluate(() => {
      const s = SSApp.state(),
        hb = s.handbook[s.site];
      return {
        n: hb.rules.length,
        sids: hb.rules.map(r => r.sid),
        lim: !!hb.away.limAt,
        tax: SSApp.salesTax(),
        week: SSApp.facts.get('hours.week'),
        closed: Object.keys(s.shifts.closed[s.site]).length,
        way: SSApp.storeWay.answered(),
      };
    });
    ok(
      /Done\. Your store is set up/.test(t) &&
        got.n > 20 &&
        got.lim &&
        got.tax === 7.25 &&
        got.week.mon === null &&
        got.week.tue[0] === '10:00' &&
        got.closed === 3 &&
        got.way,
      tag + ' B. one tap set it all: ' + JSON.stringify({ ...got, sids: undefined }),
    );
    ok(!got.sids.includes('job') && got.sids.includes('late'), tag + ' B. "we’re not hiring" is not decided for them');
    await p.shot('easysetup-done-' + tag);
    ok(/late|Clock in/i.test(await p.go('#/rules', 'staff')), tag + ' B. staff can read the rules');
    // the owner writes one of their own, then undoes the tap
    await p.evaluate(() => {
      const s = SSApp.state();
      s.handbook[s.site].rules.push({ id: 'mine', rule: 'My own rule' });
      SSApp.save(true);
    });
    await p.go('#/easysetup');
    t = await p.tap('Undo it all');
    const back = await p.evaluate(() => {
      const s = SSApp.state(),
        hb = s.handbook[s.site];
      return {
        rules: hb.rules.map(r => r.id).join(),
        lim: !!hb.away.limAt,
        week: SSApp.facts.get('hours.week'),
        closed: Object.keys(s.shifts.closed[s.site]).length,
        tax: SSApp.peopleData().margin.taxPct == null,
        way: SSApp.storeWay.answered(),
        easy: !!s.setup[s.site].easy,
      };
    });
    ok(
      back.rules === 'mine' && !back.lim && !back.week && !back.closed && back.tax && !back.way && !back.easy,
      tag + ' B. Undo takes back only what the tap did: ' + JSON.stringify(back),
    );

    // ---------- D ----------
    await p.evaluate(() => {
      const s = SSApp.state();
      delete s.okDemo;
      s.people.customers[s.site].push({
        id: 'cx',
        n: 'Pat (sample)',
        phone: '555-0100',
        orders: [
          {
            id: 'ox',
            item: 'A made-up title',
            status: 'Arrived',
            at: '2026-01-02',
            paid: 20,
            when: { Arrived: '2026-01-05' },
          },
        ],
      });
      SSApp.save(true);
    });
    t = await p.go('#/okay');
    ok(
      /Customer orders to act on/.test(t) && /A made-up title/.test(t),
      tag + ' D. a customer order that needs a person is on the OK list',
    );
    ok(/OK the 2 sure ones/.test(t), tag + ' D. two sure ones, the "Likely" box is not one of them');
    await p.shot('okay-' + tag);
    const before = await p.evaluate(() => (SSApp.state().exp || []).length);
    await p.evaluate(() => {
      const it = SSApp.state().okDemo.items,
        r = it.find(i => i.job === 'receipts');
      it.push(JSON.parse(JSON.stringify(Object.assign({}, r, { id: 9, title: 'Menards again (sample)' }))));
      SSApp.save(true);
    });
    await p.go('#/okay');
    await p.tap('OK the 3 sure ones');
    const st = await p.evaluate(() => ({
      n: (SSApp.state().exp || []).length,
      w: SSApp.state()
        .okDemo.items.map(i => i.id + i.status)
        .join(),
    }));
    ok(
      st.n === before + 1 && st.w === '1waiting,2ok,3ok,4waiting,5waiting,9waiting',
      tag + ' D. a second email about the same purchase , the email and the ad are left for a person: ' + st.w,
    );
    ok(!/sure ones/.test(await p.go('#/okay', 'lead')), tag + ' D. a shift lead has no "OK the sure ones"');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + ' no sideways scroll');
    ok(!p.errs.length, tag + ' no page errors ' + p.errs.slice(0, 2).join(' | '));
    await p.context().close();
  }

  // ---------- C. a store we set up ----------
  const store = {
    code: 'maple-42',
    url: 'https://' + 'a'.repeat(20) + '.supabase.co',
    key: 'sb_publishable_maplemaple',
  };
  const p = await open(
    { width: 390, height: 844 },
    APP + '?demo',
    `localStorage.setItem('stube-store', ${JSON.stringify(JSON.stringify(store))})`,
  );
  const real = keys =>
    p.evaluate(keys => {
      const A = SSApp;
      A.demo = false;
      window.STUBE.other = true; // the demo is the same whichever store the device opens, so say it here
      A.myRole = 'owner';
      const chain = () =>
        new Proxy(function () {}, {
          get: (t, k) => (k === 'then' ? r => r({ data: [], error: null }) : chain),
          apply: () => chain(),
        });
      A.sb = {
        from: () => chain(),
        rpc: async n =>
          n === 'setup_status'
            ? { data: { db_version: '2020-01-01', shopify: { connected: false } } }
            : { data: null, error: { message: 'stub' } },
        functions: { invoke: async () => ({ data: { ok: true, keys } }) },
      };
      return A.golive.load(true).then(() => window.STUBE.other);
    }, keys);
  ok(
    (await real({ shopify: { a: false }, ai: { a: false }, email_orders: { a: false } })) === true,
    'C. opened as a store we set up',
  );
  let t = await p.go('#/golive');
  ok(
    !/supabase|github|secret|console|dev dashboard|api key/i.test(await p.locator('main').textContent()),
    'C. Finish setup never names our accounts or keys',
  );
  ok(
    /Connect Shopify/.test(t) && /already set up for you/.test(t) && /[12] steps? left/.test(t),
    'C. only the owner’s own steps are left: ' + (t.match(/\d steps? left/) || [''])[0],
  );
  await p.shot('golive-other-store');
  t = await p.go('#/easysetup');
  ok(
    /not on yet/.test(await p.locator('main').textContent()),
    'C. something we have not switched on yet is shown honestly',
  );
  await p.shot('easysetup-other-store');
  const err = await p.evaluate(async () => ({
    a: await SSApp.fnErr('ask', null, { error: 'not-configured' }),
    b: SSApp.whyCard('x', 'Add ANTHROPIC_API_KEY', [['Open Supabase secrets', SSApp.SUPA.secrets()]]).outerHTML,
  }));
  ok(
    !err.a.fix && /ours to fix/.test(err.a.msg) && !/supabase|ANTHROPIC/i.test(err.b),
    'C. an AI key we forgot is our job, not the owner’s',
  );
  await p.evaluate(() => delete SSApp.peopleData().margin.taxPct);
  ok((await p.evaluate(() => SSApp.salesTax())) === null, 'C. no made-up tax rate in a new store');
  ok(/no sales tax rate yet/.test(await p.go('#/neworder')), 'C. taking an order says the rate is missing');
  ok(!p.errs.length, 'C. no page errors ' + p.errs.slice(0, 2).join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
