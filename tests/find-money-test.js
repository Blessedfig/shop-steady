// Run: node tests/find-money-test.js [screenshot folder]
// Money near you (#/findmoney), the walk-through (#/moneypath), the application (#/moneyapp) and the reminders:
//   A. without a browser: the town search, who covers a county (no county left out, no misspelled one), who pays what,
//      and the plain checker
//   B. in the demo app: type a town and get the people, closest first; a call-back shows on Today; the steps tick; the
//      application shares its business answers with the plan, adds up the budget and prints; a manager can't open it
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
const ctx = { window: {}, console };
ctx.window.window = ctx.window;
vm.createContext(ctx);
for (const f of ['find-money-data.js', 'find-money.js', 'opps-data.js'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'), ctx);
const X = ctx.window.SSFindMoneyLogic,
  D = ctx.window.SSFindMoney,
  OPPS = ctx.window.OPPS_CATALOG,
  TOWNS = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'midwest-towns.json'), 'utf8'));

// ---------- A ----------
const find = (t, home) => X.findTowns(TOWNS, t, home || '', 8);
ok(
  find('Antigo, WI')[0].county === 'Langlade' && find('antigo')[0].state === 'WI',
  'finds a town with or without the state',
);
ok(
  find('St Louis', 'MO')[0].state === 'MO' && find('Saint Louis')[0].city === 'St. Louis',
  '"St", "St." and "Saint" are the same',
);
ok(
  find('Springfield', 'OH')[0].state === 'OH' && find('Springfield, IL')[0].state === 'IL',
  'your own state comes first; a typed state wins',
);
ok(
  find('Columbus, WI').every(t => t.state === 'WI') && find('Columbus, WI').length >= 1,
  'a typed state keeps other states out',
);
ok(find('zzzz').length === 0 && find('a').length === 0, 'nonsense or one letter finds nothing');
ok(
  Object.keys(TOWNS).length === 12 && Object.keys(D.STATES).every(s => TOWNS[s]),
  'all 12 Midwest states have their towns',
);

const bad = [];
D.PEOPLE.forEach(p =>
  (p.counties || '').split('|').forEach(c => c && !(c in TOWNS[p.st]) && bad.push(p.org + ': ' + c)),
);
ok(!bad.length, 'every county named for a person is a real county there ' + bad.join(', '));
const noRegion = (st, level) =>
  Object.keys(TOWNS[st]).filter(c => !X.peopleFor(D.PEOPLE, { state: st, county: c })[level].length);
ok(
  !noRegion('WI', 'state').length && !noRegion('WI', 'region').length,
  'every Wisconsin county has a state and a regional person',
);
ok(
  ['MO', 'ND', 'SD', 'OH'].every(s => !noRegion(s, 'region').length),
  'every county in MO, ND, SD and OH has a regional office',
);
ok(
  D.PEOPLE.every(p => /^https:\/\//.test(p.src) && (p.phone || p.email || p.url) && p.what),
  'every person has a source, a way to reach them and a plain job description',
);
ok(
  D.PEOPLE.every(p => !p.phone || /^\d{3}-\d{3}-\d{4}( ext\. \d+)?$/.test(p.phone)),
  'phone numbers are complete',
);
ok(
  X.peopleFor(D.PEOPLE, { state: 'WI', county: 'Langlade' }).county.length === 1,
  'a county office shows only in its county',
);
ok(!X.peopleFor(D.PEOPLE, { state: 'WI', county: 'Dane' }).county.length, 'and nowhere else');
ok(
  Object.keys(D.FOR).every(id => OPPS.some(o => o.id === id)),
  'every program tagged with a purpose is on the list',
);
ok(
  new Set(OPPS.map(o => o.id)).size === OPPS.length && OPPS.every(o => o.link && o.amount && o.who),
  'program ids are unique and each has a link',
);

const grant = { kind: 'grant', max: 5000, share: 0.5, reimburse: true };
let s = X.split([{ cost: 6000 }, { cost: '2000' }], grant);
ok(
  s.total === 8000 && s.from === 4000 && s.you === 4000 && s.upFront === 8000,
  'half-and-half grant: pays 4,000 of 8,000, and you front it all',
);
s = X.split([{ cost: 30000 }], grant);
ok(s.from === 5000 && s.you === 25000, 'a grant never pays past its cap');
s = X.split([{ cost: 1000 }], grant, 900);
ok(s.from === 500, 'asking for more than its share doesn’t raise it');
s = X.split([{ cost: 1000 }, { cost: -50 }, { cost: 'x' }], null, 400);
ok(
  s.total === 1000 && s.from === 400 && s.upFront === 600,
  'no program picked: takes what you ask for; bad numbers count as 0',
);
const full = {
  title: 'New windows',
  problem: 'We lose $90 a month',
  plan: 'Swap them',
  community: 'A warm shop',
  proof: 'The bill',
  match: 'Savings',
  rows: [{ what: 'Windows', cost: 4000, bid: true }],
};
ok(X.review(full, grant, { biz: 'A shop' }, false).length === 0, 'a full application has nothing to fix');
ok(
  X.review(Object.assign({}, full, { problem: 'It just does' }), grant, { biz: 'x' }).some(r => /number/.test(r.t)),
  'a reason with no number is caught',
);
ok(
  X.review(Object.assign({}, full, { started: 'yes' }), grant, { biz: 'x' })[0].level === 'stop',
  'work already started is the first warning',
);
ok(
  X.review(Object.assign({}, full, { rows: [{ what: 'Sign', cost: 1500 }] }), grant, { biz: 'x' }).some(r =>
    /written price for: Sign/.test(r.t),
  ),
  'a big line with no written price is named',
);
ok(
  X.review(full, grant, { biz: 'x' }, true).some(r => /landlord/.test(r.t)),
  'renters are told to ask the landlord',
);
const code = ['find-money.js', 'find-money-learn-data.js']
  .map(f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'))
  .join('');
ok(!/Fig Tree/.test(code), 'no real store’s name in the code');

// ---------- B ----------
(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.log('SKIP browser part (no playwright)');
    process.exit(fails ? 1 : 0);
  }
  const b = await chromium.launch(),
    c = await b.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: OUT ? 2 : 1,
      serviceWorkers: 'block',
    });
  const T = {
    html: 'text/html',
    js: 'text/javascript',
    css: 'text/css',
    json: 'application/json',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    png: 'image/png',
  };
  await c.route('**/*', rt => rt.abort());
  await c.route('https://shop.test/**', rt => {
    let q = decodeURIComponent(new URL(rt.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (q.endsWith('/')) q += 'index.html';
    const f = path.join(ROOT, q);
    if (!fs.existsSync(f)) return rt.fulfill({ status: 404, body: '' });
    rt.fulfill({ body: fs.readFileSync(f), contentType: T[q.split('.').pop()] || 'application/octet-stream' });
  });
  const page = await c.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.findMoney && document.querySelector('main .view'));
  const as = async t => {
    await page.evaluate(x => {
      SSApp.state().tier = x;
      SSApp.save();
    }, t);
  };
  const go = async hash => {
    await page.evaluate(x => {
      if (location.hash === x) SSApp.route();
      else location.hash = x;
    }, hash);
    await page.waitForTimeout(400);
  };
  const text = () => page.locator('main .view').innerText();
  const shot = async n => {
    if (OUT) await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
  };
  await as('owner');
  await go('#/findmoney');
  await page.waitForSelector('[data-rung="Your county"]');
  let t = await text();
  ok(
    /Antigo, Wisconsin/.test(t) && /Melissa Kieper/.test(t) && /Call this one first/i.test(t),
    'opens on the store’s own town, with the county’s person first',
  );
  ok(
    t.indexOf('Your county') < t.indexOf('Your region') && t.indexOf('Your region') < t.indexOf('The state of'),
    'closest first: county, region, state',
  );
  ok((await page.locator('a[href^="tel:7156232085"]').count()) === 1, 'the number is one tap to call');
  await shot('findmoney-phone');
  await page.getByRole('button', { name: 'Free advice' }).click();
  ok(
    !/WWBIC small business loan/.test(await page.locator('[data-rung="Programs to ask about"]').innerText()),
    'picking a purpose narrows the programs',
  );
  await page.getByLabel('Your town').fill('Sedalia');
  await page.getByRole('option', { name: /Sedalia, MO/ }).click();
  t = await text();
  ok(/Christopher Hess/.test(t) && !/Melissa Kieper/.test(t), 'another town shows its own people');
  ok(/don’t have a checked name/.test(t), 'no checked name for a county says so and offers a search');
  await page.getByLabel('Your town').fill('Antigo, WI');
  await page.getByLabel('Your town').press('Enter');
  const first = page.locator('[data-rung="Your county"]');
  await first.locator('summary').click();
  await first.locator('textarea').fill('Money left until June');
  await first.locator('input[type=date]').fill(await page.evaluate(() => SSApp.isoDay(new Date())));
  await first.locator('input[type=date]').blur();
  const due = await page.evaluate(() => ({ list: SSAreas.needsList().map(x => x.t), calls: SSApp.state().opps.calls }));
  ok(
    due.list.some(x => /Call Melissa Kieper.* back today/.test(x)),
    'a call-back due today is on the Today list',
  );
  ok(/until June/.test(JSON.stringify(due.calls)), 'what they said is kept');

  await go('#/moneypath');
  ok(
    (await page.locator('[data-step]').count()) === 7 && (await page.locator('details[data-step][open]').count()) === 1,
    'seven steps, one open',
  );
  await shot('moneypath-phone');
  await page.locator('[data-step=what] input[type=checkbox]').check();
  await page.waitForTimeout(300);
  ok(
    (await page.locator('[data-step=kind]').getAttribute('open')) !== null && /1 of 7 done/.test(await text()),
    'ticking one opens the next',
  );

  await go('#/moneyapp/antigo-search');
  await page.getByLabel('Name the project').fill('New front windows');
  await page.getByLabel('Why does this matter?').fill('They leak');
  await page.getByLabel('About the business').fill('A bookstore on Main Street');
  await page.getByLabel('Line 1: what you’ll buy').fill('Windows');
  await page.getByLabel('Line 1: cost').fill('8000');
  await page.getByLabel('Line 1: cost').blur();
  t = await text();
  ok(
    /\$8,000/.test(t) && /\$4,000/.test(t) && /Put one number in/.test(t),
    'the budget adds up and the checker points at the missing number',
  );
  ok(
    await page.evaluate(() => SSApp.capital.LR().plan.biz === 'A bookstore on Main Street'),
    'the business answer is the business plan’s own',
  );
  await shot('moneyapp-phone');
  await page.getByRole('button', { name: 'I sent it' }).click();
  const after = await page.evaluate(() => ({
    t: SSApp.opps.trackOf('antigo-search'),
    want: SSApp.addDays(SSApp.isoDay(new Date()), 14),
  }));
  ok(after.t.status === 'Sent' && after.t.remind === after.want, '"I sent it" sets a follow-up two weeks out');
  await go('#/moneyprint/antigo-search');
  t = await text();
  ok(
    /New front windows/.test(t) && /\(to follow\)/.test(t) && /Amount requested/.test(t),
    'the printed copy has the answers and marks blanks',
  );

  // reminders: one notice at each step, with its own id
  const steps = await page.evaluate(() => {
    const o = SSApp.opps,
      row = o.trackOf('antigo-search'),
      day = SSApp.isoDay(new Date());
    row.status = 'Applying';
    return [40, 30, 20, 14, 7, 1, 0].map(n => {
      row.remind = SSApp.addDays(day, n);
      const x = o.moneyDates().find(d => d.id.startsWith('remind-'));
      return x ? +x.id.split(':').pop() : null;
    });
  });
  ok(JSON.stringify(steps) === '[null,30,30,14,7,1,0]', 'reminders come at 30, 14, 7 and 1 days and on the day');
  await go('#/opps');
  t = await text();
  ok(
    /Last checked/.test(t) && /Who to call near you/.test(t) && !/Angie Close/.test(t),
    'the program list shows its date and leads to the people',
  );
  await shot('opps-phone');
  const stale = await page.evaluate(() => {
    const was = window.OPPS_CHECKED;
    window.OPPS_CHECKED = '2026-01-01';
    const x = SSApp.opps.checkedLine().textContent;
    window.OPPS_CHECKED = was;
    return x;
  });
  ok(/a while ago/.test(stale), 'an old list says so');

  for (const l of ['whomoney', 'grantreal', 'grantapp', 'grantscam']) {
    await go('#/lesson/' + l);
    ok(/Learn|step|Steps/i.test(await text()) && (await text()).length > 400, 'lesson ' + l + ' opens');
  }
  await shot('lesson-grantscam-phone');
  await as('manager');
  await go('#/moneyapp');
  ok(!(await page.getByLabel('Name the project').count()), 'a manager can’t open the application');
  await go('#/findmoney');
  ok(/Melissa Kieper/.test(await text()), 'a manager can find who to call');
  await as('staff');
  await go('#/findmoney');
  ok(!/Melissa Kieper/.test(await text()), 'front desk can’t open it');
  if (OUT) {
    await as('owner');
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const x of ['findmoney', 'moneypath', 'moneyapp/antigo-search']) {
      await go('#/' + x);
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, x.split('/')[0] + '-desktop.png') });
    }
  }
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All find-money checks passed');
  process.exit(fails ? 1 : 0);
})();
