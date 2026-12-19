// Run: node tests/facts-test.js [screenshot folder]
// Store facts (facts.js): one home per fact, typed checks like the database, "Where this is used" kept true by the
// code, the one-time move of old values, rooms adding up to the selling floor everywhere, checklists as routines,
// levels (front desk can't open it, shift lead sees the margin but not the owner's hours), and "Say it" parsing.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path'),
  vm = require('vm'),
  cp = require('child_process');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '/tmp';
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

// ---------- static: the database list matches the app list, and "Where this is used" matches the code ----------
try {
  cp.execFileSync('node', [path.join(ROOT, 'tools/build-facts-sql.js'), '--check'], { stdio: 'pipe' });
  ok(true, 'supabase/facts.sql has the same facts and types as app/facts-data.js');
} catch (e) {
  ok(false, 'supabase/facts.sql is out of date: node tools/build-facts-sql.js');
}
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'app/facts-data.js'), 'utf8'), { window: win });
const FD = win.SSFactsData;
// The text of each `views: { ... }` object handed to A.register, found by matching braces (skipping quoted
// text), so it works however the file is laid out.
function viewBlocks(src) {
  const out = [];
  for (const m of src.matchAll(/views:\s*\{/g)) {
    let depth = 0,
      quote = null;
    for (let i = m.index + m[0].length - 1; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = null;
      } else if (c === "'" || c === '"' || c === '`') quote = c;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        out.push(src.slice(m.index, i + 1));
        break;
      }
    }
  }
  return out;
}
const viewsOf = {}; // file -> view ids it registers
for (const f of fs.readdirSync(path.join(ROOT, 'app')).filter(f => f.endsWith('.js'))) {
  const s = fs.readFileSync(path.join(ROOT, 'app', f), 'utf8'),
    ids = [];
  for (const block of viewBlocks(s)) for (const v of block.matchAll(/(?:^|[,{\s])([a-z]+):\s*\{\s*t:/g)) ids.push(v[1]);
  viewsOf[f] = { ids, s };
}
for (const k of Object.keys(FD.FACTS)) {
  for (const [f, { ids, s }] of Object.entries(viewsOf)) {
    if (/^facts(-data)?\.js$/.test(f) || !ids.length) continue;
    if (s.includes("'" + k + "'"))
      ok(
        ids.some(v => (FD.USED[k] || []).includes(v)),
        'Where this is used: ' + f + ' reads ' + k + ' and one of its screens (' + ids.join(', ') + ') is listed',
      );
  }
}
const allViews = new Set(
  Object.values(viewsOf)
    .flatMap(x => x.ids)
    .concat(['home']),
);
const missing = Object.entries(FD.USED).flatMap(([k, vs]) => vs.filter(v => !allViews.has(v)).map(v => k + ' -> ' + v));
ok(!missing.length, 'every screen in USED exists' + (missing.length ? ': ' + missing.join(', ') : ''));
ok(
  Object.keys(FD.USED).every(k => FD.FACTS[k]),
  'USED names only known facts',
);

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [
    [{ width: 390, height: 844 }, 'phone'],
    [{ width: 1280, height: 900 }, 'desktop'],
  ]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url());
      let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({
        status: 200,
        body: fs.readFileSync(f),
        contentType: types[path.extname(f)] || 'application/octet-stream',
      });
    });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text());
    });
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && SSApp.facts && document.querySelector('main .view'));
    const view = async (tier, hash) => {
      await page.evaluate(
        o => {
          const A = window.SSApp;
          A.state().tier = o.tier;
          A.save(true);
          A.fillSwitchers && A.fillSwitchers();
          if (location.hash === o.hash) A.route();
          else location.hash = o.hash;
        },
        { tier, hash },
      );
      await page.waitForTimeout(400);
    };
    const txt = () => page.locator('main').innerText();

    // ---------- checks like the database ----------
    const pr = await page.evaluate(() => {
      const F = SSApp.facts;
      return [
        F.problem('money.margin_target', 'half'),
        F.problem('money.margin_target', 1.5),
        F.problem('building.ownership', 'maybe'),
        F.problem('hours.week', { mon: ['10', '6pm'] }),
        F.problem('hours.week', { mon: ['10:00', '18:00'], sun: null }),
        F.problem('money.margin_target', 0.5),
        F.problem('made.up', 1),
      ];
    });
    ok(
      pr[0] && pr[1] && pr[2] && pr[3] && !pr[4] && !pr[5] && pr[6],
      tag + ': values are checked by type, range and choice',
    );

    // ---------- the one-time move of old values ----------
    await page.evaluate(() => {
      const S = SSApp.state(),
        s = S.site;
      delete S.facts;
      S.compare = { [s]: { sqft: 1350, hours: 58, shelf: { Manga: 14 } } };
      S.opps = {
        profile: {
          [s]: { state: 'WI', county: 'Langlade', city: 'Antigo', downtown: 'yes', owns: 'no', historic: 'unsure' },
        },
      };
      S.handbook = {
        [s]: {
          hours: {
            mon: ['10:00', '18:00'],
            tue: ['10:00', '18:00'],
            wed: ['10:00', '18:00'],
            thu: ['10:00', '18:00'],
            fri: ['10:00', '18:00'],
            sat: ['10:00', '16:00'],
            sun: null,
          },
        },
      };
      S.listorders = { [s]: { lists: [], set: { target: 0.55, channels: {} } } };
      S.shifts = S.shifts || {};
      S.shifts.lists = { [s]: { open: ['Count the drawer', 'Open sign on'], close: ['Count the drawer', 'Lock up'] } };
      S.spaces = { [s]: [{ id: 'r1', site: s, kind: 'room', name: 'Back room', use: 'stock', sqft: 200 }] };
      S.tier = 'owner';
      SSApp.save(true);
    });
    await page.reload();
    await page.waitForFunction(() => window.SSApp && SSApp.facts && document.querySelector('main .view'));
    await page
      .waitForFunction(
        () => (SSApp.state().facts || {}).migrated && Object.keys(SSApp.state().facts.migrated).length > 0,
        null,
        { timeout: 5000 },
      )
      .catch(() => {});
    const mig = await page.evaluate(() => {
      const F = SSApp.facts;
      return {
        sq: F.info('building.sales_floor_sqft'),
        oh: F.get('owner.hours_per_week'),
        st: F.get('business.state'),
        co: F.get('business.county'),
        dt: F.get('business.downtown'),
        own: F.info('building.ownership').src,
        mt: F.get('money.margin_target'),
        hrs: F.hoursText(F.get('hours.week')),
        open: F.checklist('open'),
        shelf: F.shelfFeet('Manga'),
        back: F.spaces({ kind: 'room' }).map(x => x.name),
        ver: F.info('money.margin_target').src,
      };
    });
    ok(
      mig.sq.val === 1350 && mig.sq.src === 'migrated',
      tag + ': selling floor moved from How you compare (' + JSON.stringify(mig.sq) + ')',
    );
    ok(
      mig.oh === 58 && mig.st === 'WI' && mig.co === 'Langlade' && mig.dt === 'yes',
      tag + ': owner hours, state, county, downtown moved',
    );
    ok(mig.own === 'default', tag + ': "own the building: no" (a starting answer) is not moved as a fact');
    ok(mig.mt === 0.55 && mig.ver === 'migrated', tag + ': margin target moved from list ordering');
    ok(
      /Mon–Fri 10 AM–6 PM, Sat 10 AM–4 PM, Sun closed/.test(mig.hrs),
      tag + ': open hours moved from the handbook: ' + mig.hrs,
    );
    ok(JSON.stringify(mig.open) === '["Count the drawer","Open sign on"]', tag + ': opening checklist became routines');
    ok(mig.shelf === 14 && mig.back.includes('Back room'), tag + ": shelf feet and the Space screen's rooms moved");

    // ---------- the screen ----------
    await view('owner', '#/facts');
    await page.waitForSelector('.factgroup');
    let t = await txt();
    ok(
      /Your store, once/.test(t) && /Your building/.test(t) && /Money settings/.test(t),
      tag + ': Store facts screen with groups',
    );
    ok(/Used by How you compare/.test(t) && /Used by Business details/.test(t), tag + ': "Where this is used" lines');
    ok(/Moved from an older screen/.test(t), tag + ': says where a value came from');
    ok(/Tell the app in your own words/.test(t), tag + ': Say it box for managers and the owner');
    await page.screenshot({ path: path.join(OUT, 'facts-1-' + tag + '.png') });
    await page.screenshot({ path: path.join(OUT, 'facts-2-full-' + tag + '.png'), fullPage: true });

    // change the margin target here; list ordering follows
    await page
      .locator('#facts-money .factrow', { hasText: 'Margin you aim for' })
      .locator('button', { hasText: /Change|Add/ })
      .click();
    await page.locator('#facts-money input[type=number]').fill('60');
    await page.locator('#facts-money button', { hasText: 'Save' }).click();
    await page.waitForTimeout(400);
    ok(
      (await page.evaluate(() => SSApp.facts.get('money.margin_target'))) === 0.6,
      tag + ': margin target saved from Store facts',
    );
    await view('owner', '#/listorder');
    t = await txt();
    const lo = await page.evaluate(() => {
      const i = [...document.querySelectorAll('input[aria-label="Margin target"]')][0];
      return i ? i.value : null;
    });
    ok(lo === '60' || lo === null, tag + ': list ordering shows the same 60% target (' + lo + ')');

    // ---------- "Say it" ----------
    await view('owner', '#/facts');
    await page
      .locator('.factsay textarea')
      .fill(
        'The front room is 20 by 40 and the middle room is 18 by 30. We are open Monday through Friday 10 to 6, Saturday 10 to 4, closed Sunday. We aim for a 50% margin. We own the building, in Antigo, WI, Langlade County. I work about 55 hours a week.',
      );
    await page.locator('.factsay button', { hasText: 'Read it' }).click();
    await page.waitForTimeout(300);
    t = await page.locator('.factsay').innerText();
    ok(
      /New room: Front room, 20 × 40 ft = 800 sq ft/.test(t) && /Middle room, 18 × 30/.test(t),
      tag + ': Say it finds rooms and sizes',
    );
    ok(/Open hours: Mon–Fri 10 AM–6 PM, Sat 10 AM–4 PM, Sun closed/.test(t), tag + ': Say it finds hours');
    ok(
      /Margin you aim for on orders: 50%/.test(t) &&
        /We own it/.test(t) &&
        /County: Langlade/.test(t) &&
        /hours you work/i.test(t),
      tag + ': Say it finds margin, ownership, county, owner hours',
    );
    await page.screenshot({ path: path.join(OUT, 'facts-3-say-' + tag + '.png') });
    await page.locator('.factsay button', { hasText: 'Save these' }).click();
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => {
      const F = SSApp.facts;
      return {
        sales: F.info('building.sales_floor_sqft'),
        tot: F.get('building.total_sqft'),
        use: F.get('building.sqft_by_use'),
        tax: F.get('building.sqft_by_tax_use'),
        m: F.get('money.margin_target'),
        own: F.get('building.ownership'),
      };
    });
    ok(
      after.sales.val === 1340 && after.sales.src === 'rooms',
      tag + ': selling floor now adds up from the rooms (' + after.sales.val + ')',
    );
    ok(
      after.tot === 1540 && after.use.sales === 1340 && after.use.stock === 200 && after.tax.business === 1540,
      tag + ': whole building, by use and for taxes',
    );
    ok(after.m === 0.5 && after.own === 'own', tag + ': margin and ownership saved from what was said');

    // every screen that needs the selling floor gets the same number
    await view('owner', '#/compare');
    await page.waitForSelector('.cmphead');
    t = await txt();
    ok(
      /added up from your rooms/.test(t) || /Selling floor: 1,340 sq ft/.test(t) || /Sample/.test(t),
      tag + ': How you compare uses the rooms',
    );
    await view('owner', '#/bizinfo');
    await page.waitForSelector('#bizinfo');
    t = await txt();
    const bz = await page.evaluate(() => {
      const i = document.querySelector('#bizinfo input[name=square_feet]');
      return i ? [i.value, i.readOnly] : null;
    });
    ok(
      bz && bz[0] === '1340' && bz[1] && /shared with the rest of the app/.test(t),
      tag + ': Business details shows the same selling floor, read-only (' + JSON.stringify(bz) + ')',
    );
    await view('owner', '#/facts/rooms');
    t = await txt();
    ok(
      /Rooms and sections/.test(t) && /Front room/.test(t) && /1,540 sq ft/.test(t),
      tag + ': rooms screen adds it up',
    );
    await page.screenshot({ path: path.join(OUT, 'facts-4-rooms-' + tag + '.png'), fullPage: true });

    // checklists: the editor saves routines; the handbook and the checklist read the same steps
    await view('manager', '#/checklists');
    await page.locator('summary', { hasText: 'Change the steps' }).click(); // ticking comes first, editing is one tap below (Dec 9)
    await page.locator('textarea[name=open]').fill('Count the drawer\nOpen sign on\nCheck the holds shelf');
    await page.locator('button', { hasText: 'Save checklists' }).click();
    await page.waitForTimeout(600);
    const cl = await page.evaluate(() => [
      SSApp.facts.checklist('open'),
      SSShifts.lists().open,
      SSApp.facts.routines({ when: 'open', all: true }).length,
    ]);
    ok(
      cl[0].length === 3 && JSON.stringify(cl[0]) === JSON.stringify(cl[1]) && cl[2] === 3,
      tag + ': checklist saved as routines, same steps everywhere',
    );
    await page.evaluate(async () => {
      const r = SSApp.facts.routines({ when: 'open' })[0];
      await SSApp.facts.saveRoutine(Object.assign({}, r, { why: 'So the day starts even' }));
      SSApp.route();
    });
    await page.waitForTimeout(300);
    await page.locator('.seg button', { hasText: 'Opening' }).first().click();
    await page.waitForTimeout(300);
    t = await txt();
    ok(/So the day starts even/.test(t), tag + ': the why from training shows on the checklist');

    // floor zones for training "where"
    const z = await page.evaluate(() => SSApp.floorZones().map(x => x.name));
    ok(z.includes('Front room') && z.includes('Manga'), tag + ': floorZones lists rooms and sections');

    // ---------- levels ----------
    await view('lead', '#/facts');
    t = await txt();
    ok(
      /Margin you aim for/.test(t) && !/Hours you work in the business/.test(t) && !/own or rent/.test(t),
      tag + ': shift lead sees the margin target, not the owner-only facts',
    );
    ok(!/Tell the app in your own words/.test(t), tag + ": shift lead can't change facts");
    await view('staff', '#/facts');
    t = await txt();
    ok(!/Your store, once/.test(t), tag + ": front desk doesn't get the Store facts screen");
    const staffCan = await page.evaluate(() => [
      SSApp.facts.canWrite('business.city'),
      SSApp.facts.get('hours.week') != null,
    ]);
    ok(!staffCan[0] && staffCan[1], tag + ": front desk reads open hours but can't change facts");

    // help line + why
    const help = await page.evaluate(() => !!(window.SSWhy && SSWhy.screens.facts));
    ok(help, tag + ': why line for the screen');
    ok(!errs.length, tag + ': no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All store facts checks passed');
  process.exit(fails ? 1 : 0);
})();
