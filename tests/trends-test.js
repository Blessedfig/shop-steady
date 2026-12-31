// Run: node tests/trends-test.js [screenshot folder]
// What will sell (#/trends):
//   A. the ranking without a browser: own sales and counter asks count most; outside charts add, and fade after 3 months;
//      a series already on order says so; a weak signal is "a guess" with 1 copy; a pasted ICv2 chart is read
//   B. in the demo app: a lead opens the screen, the list shows why / how sure / keep, "Keep in stock" writes the target
//      without lowering an existing one, staff can't open it, no page errors
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
};
const ctx = {
  window: { SSApp: { register() {}, isoDay: d => d.toISOString().slice(0, 10) } },
  console,
  Date,
  Set,
  Map,
  Object,
  Array,
  String,
  Math,
  JSON,
  RegExp,
  Number,
  isFinite,
};
ctx.window.window = ctx.window;
vm.createContext(ctx);
['trends-data.js', 'trends.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), ctx));
const T = ctx.window.SSTrends,
  D = ctx.window.SSTrendsData;
ok(!!(T && D && D.SERIES.length > 20), 'trends-data and trends load; ' + D.SERIES.length + ' outside series');
ok(
  D.SERIES.every(
    s =>
      (s.chart || []).every(c => D.SOURCES[c[0]]) &&
      (!s.anime || D.SOURCES[s.anime.src]) &&
      (!s.release || D.SOURCES[s.release.src]),
  ),
  'every outside signal points at a listed source',
);
ok(
  Object.values(D.SOURCES).every(s => /^https:\/\//.test(s.url) && /^\d{4}-\d{2}$/.test(s.month)),
  'every source is an https page with the month it describes',
);

const base = {
  now: '2026-12-04',
  outside: D.SERIES,
  sources: D.SOURCES,
  routes: D.ROUTES,
  charts: [],
  sales: [],
  wants: [],
  likes: [],
  onOrder: [],
  partial: [],
};
const run = x => T.build(Object.assign({}, base, x)).rows;
const by = (rows, s) => rows.find(r => r.series === s);
// A1. own sales beat a national chart
let rows = run({
  keep: [
    {
      series: 'Kaguya-sama: Love Is War',
      v1: 3,
      other: 2,
      tier: 'Core',
      through: 'Faire (Hachette / S&S)',
      why: 'sold 13 Oct 30-Nov 27',
    },
  ],
});
ok(
  by(rows, 'Kaguya-sama: Love Is War').rank < by(rows, 'Spy x Family').rank,
  'Kaguya-sama (13 sold here, no chart) ranks above Spy x Family (national chart only)',
);
ok(by(rows, 'Kaguya-sama: Love Is War').conf === 'high', 'selling 13 here is "sure" even with no outside signal');
// A2. both kinds agree = sure; chart only = not sure; unknown to the store = "new for you"
rows = run({ sales: [{ title: 'Chainsaw Man, Vol. 1', sold: 3 }], wants: [{ text: 'Chainsaw Man 23-24 preorder' }] });
const cm = by(rows, 'Chainsaw Man');
ok(
  cm.conf === 'high' && cm.sold === 3 && cm.asks === 1 && cm.why.some(w => /#1 on BookScan/.test(w.t)),
  'Chainsaw Man: 3 sold + a counter ask + #1 chart = sure, and each reason is listed',
);
ok(
  by(rows, 'Jujutsu Kaisen').isNew && by(rows, 'Jujutsu Kaisen').conf !== 'high',
  'Jujutsu Kaisen: chart only, so "new for you" and not "sure"',
);
const guess = rows.find(r => r.conf === 'low');
ok(guess && guess.keep === 1, 'a guess keeps just 1 copy (' + (guess && guess.series) + ')');
// A3. old charts fade
const later = T.build(Object.assign({}, base, { now: '2027-06-15' })).rows;
ok(!by(later, 'The Summer Hikaru Died'), 'eight months on, a chart-only series drops off the list');
// A4. already on order + an unshipped Faire order that may hold it
rows = run({
  onOrder: [
    { t: 'Steel Ball Run, Vol. 8 (HC)', qty: 2, ven: 'Faire', order: 'ABC', date: '2026-11-07', state: 'waiting' },
  ],
  partial: [{ ven: 'Faire', order: 'TESTORD789', brand: 'Simon & Schuster', date: '2026-11-07', known: 5, size: 76 }],
});
const jo = by(rows, "JoJo's Bizarre Adventure: Part 7--Steel Ball Run");
ok(
  jo.comingQty === 2 && jo.maybe.length === 1,
  'Steel Ball Run: 2 already ordered (matched by its short name) and the 76-item S&S Faire order is flagged',
);
ok(
  jo.route.status === 'check' && by(rows, 'Gachiakuta').route.status === 'open',
  'VIZ comes through Faire, to be checked; Kodansha through PRH, open today',
);
// A5. a pasted chart
const pasted = T.readChart(
  '| 1 | Moon Garden Vol. 3 | Yen Press |\n2. Chainsaw Man Vol. 23 (VIZ Media)\n3\tPaper Kite Vol. 1\tKodansha\nnot a rank line',
);
ok(
  pasted.length === 3 &&
    pasted[0].title === 'Moon Garden Vol. 3' &&
    pasted[0].pub === 'Yen Press' &&
    pasted[1].pub === 'VIZ Media' &&
    pasted[2].title === 'Paper Kite Vol. 1',
  'a pasted chart is read in table, "1." and tab layouts',
);
rows = run({ charts: [{ id: 'x', month: '2026-11', source: 'BookScan Nov', entries: pasted }] });
ok(
  by(rows, 'Moon Garden') && by(rows, 'Moon Garden').isNew && by(rows, 'Moon Garden').route.status === 'check',
  "a series new to the pasted chart gets a row and its publisher's route",
);
ok(
  T.seriesOf('Witch Hat Atelier: Grimoire Edition Vol. 1 HC') === 'Witch Hat Atelier: Grimoire Edition' &&
    T.seriesOf('Chainsaw Man, Vol. 22') === 'Chainsaw Man',
  'series names come off volume titles',
);
// A6. keep rows don't swallow each other
rows = run({
  keep: [
    { series: 'Dragon Maid Elma', v1: 1, why: 'PRH shipped 1 since Oct' },
    { series: 'Dragon Maid', v1: 1, why: 'sold 2 Oct 30-Nov 27' },
  ],
});
ok(
  by(rows, 'Dragon Maid') && by(rows, 'Dragon Maid').onKeep.v1 === 1,
  '"Dragon Maid" and "Dragon Maid Elma" keep separate rows',
);

// ---------- B: in the demo app ----------
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part: no playwright');
    return done();
  }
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
  const b = await chromium.launch();
  const mk = async vp => {
    const c = await b.newContext({ viewport: vp, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
    await c.route('https://shop.test/**', rt => {
      const u = new URL(rt.request().url());
      let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: 'nf' });
      rt.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const page = await c.newPage();
    page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text());
    });
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    await page.evaluate(() => {
      const S = SSApp.state();
      S.tier = 'lead';
      S.keep = [
        {
          id: 'k1',
          site: S.site,
          series: 'Apothecary Diaries',
          v1: 3,
          other: 2,
          tier: 'Core',
          through: 'PRH direct',
          why: 'sold 10 Oct 30-Nov 27',
        },
      ];
      S.wants = {
        list: [{ id: 'w1', site: S.site, at: new Date().toISOString(), text: 'Chainsaw Man 23', status: 'new' }],
      };
      SSApp.save(true);
      location.hash = '#/trends';
    });
    await page.waitForTimeout(500);
    return page;
  };
  const page = await mk({ width: 390, height: 844 });
  const txt = () => page.textContent('main');
  ok(
    /What will sell/.test(await txt()) && /#1 Apothecary Diaries/.test(await txt()),
    'a shift lead opens What will sell; Apothecary Diaries (sells here + anime) is #1',
  );
  ok(
    /Sure/.test(await txt()) &&
      /Keep \d of/.test(await txt()) &&
      /Check a vendor/.test(await txt()) &&
      /Can order today/.test(await txt()),
    'rows show how sure, how many to keep, and whether to check the vendor first',
  );
  ok(/1 counter ask/.test(await txt()), 'the counter note "Chainsaw Man 23" counts as an ask');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'trends-1-top-phone.png') });
  ok(
    await page.locator('button:has-text("On keep-in-stock")').first().isDisabled(),
    'Apothecary already keeps 3: its button is off, the number is never lowered',
  );
  const jjk = page.locator('.item.trend', { hasText: 'Jujutsu Kaisen' }).first();
  await jjk.locator('button:has-text("in stock")').click();
  await page.waitForTimeout(200);
  const k = await page.evaluate(() => SSApp.state().keep.find(x => x.series === 'Jujutsu Kaisen'));
  ok(
    k && k.v1 >= 1 && k.tier === 'Carry' && /trend #/.test(k.why),
    '"Keep in stock" adds Jujutsu Kaisen to the keep-in-stock list with the reason',
  );
  ok(
    (await jjk.locator('a[href^="#/titles/"]').count()) === 1,
    'each row links to Title search for that series (ordering stays there, with the already-ordered guard)',
  );
  const ext = await page.$$eval('main a[target=_blank]', as =>
    as.every(a => /^https:/.test(a.href) && /noopener/.test(a.rel)),
  );
  ok(ext, 'every source link is https and opens in a new tab with noopener');
  // paste a chart
  await page.click('summary:has-text("Add a newer chart")');
  await page.fill(
    'textarea[aria-label="Paste a chart"]',
    '1 | Moon Garden Vol. 3 | Yen Press\n2 | Chainsaw Man Vol. 23 | VIZ Media',
  );
  await page.click('button:has-text("Add this chart")');
  await page.waitForTimeout(300);
  ok(/Moon Garden/.test(await txt()), 'a pasted chart adds its series to the ranking');
  // 90-day check: the scorecard grades saved calls against what sold, and suggests (never applies) one weight change
  await page.click('summary:has-text("How the calls did")');
  await page.waitForTimeout(300);
  let sc = await page.locator('.tr-score').innerText();
  ok(
    /sold at least one/.test(sc) &&
      /Driven by your customers/.test(sc) &&
      /Driven by outside charts/.test(sc) &&
      /Weight on outside signals now: 1/.test(sc),
    'scorecard shows hit rates by confidence and by signal',
  );
  await page.evaluate(() => {
    const t = SSApp.state().trends[SSApp.state().site];
    t.calls = [{ at: SSApp.addDays(SSApp.isoDay(new Date()), -10), rows: [] }];
    SSApp.save(true);
    SSApp.route();
  });
  await page.waitForTimeout(300);
  // a redraw keeps an open section open (scroll-keep, Dec 9), so open it only if it is closed
  await page.evaluate(() => {
    const d = [...document.querySelectorAll('main details')].find(x =>
      /How the calls did/.test(x.querySelector('summary').textContent),
    );
    if (d) d.open = true;
  });
  await page.waitForTimeout(200);
  ok(
    /first check is on/.test(await page.locator('.tr-score').innerText()),
    'before 90 days it says when the first check is',
  );
  ok(
    (await page.evaluate(() => SSApp.state().trends[SSApp.state().site].outsideScale || 1)) === 1,
    'nothing changes the weights by itself',
  );
  if (OUT) {
    await page.evaluate(() => scrollTo(0, 0));
  }
  await page.evaluate(() => {
    SSApp.state().tier = 'staff';
    SSApp.save(true);
    location.hash = '#/home';
    location.hash = '#/trends';
  });
  await page.waitForTimeout(300);
  ok(!/#1 Apothecary/.test(await txt()), "front desk staff don't see the ranking");
  ok(page.errs.length === 0, 'No page errors' + (page.errs.length ? ': ' + page.errs.join(' | ') : ''));
  if (OUT) {
    const d = await mk({ width: 1280, height: 900 });
    await d.screenshot({ path: path.join(OUT, 'trends-2-desktop.png') });
  }
  await b.close();
  done();
})().catch(e => {
  console.error(e);
  fails++;
  done();
});
function done() {
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
}
