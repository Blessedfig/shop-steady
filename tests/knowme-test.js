// Run: node tests/knowme-test.js [screenshot folder]
// Know yourself (the owner's free Big Five), in the demo build served from disk:
//   A. the questions: 20, four for each trait, and every trait has its words for low, middle and high
//   B. only the owner opens it; one question at a time, back, stop and pick up again; skipping
//   C. scoring, with the backwards questions turned round
//   D. private: not in the synced state, gone for staff, gone after signing out
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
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

// A
global.window = {};
require('../app/knowme-data.js');
const D = global.window.SSKnowMeData;
ok(D.ITEMS.length === 20 && new Set(D.ITEMS.map(i => i.id)).size === 20, '20 different questions');
for (const tr of D.TRAITS)
  ok(
    D.ITEMS.filter(i => i.trait === tr.id).length === 4 &&
      ['low', 'mid', 'high'].every(l => tr[l].good && tr[l].watch && tr[l].hire),
    tr.id + ': four questions and all its words',
  );

async function run(b, viewport, tag) {
  const ctx = await b.newContext({ viewport, serviceWorkers: 'block' });
  await ctx.route('https://shop.test/**', r => {
    let p = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(),
    errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.knowMe && document.querySelector('main .view'));
  const view = async (tier, hash) => {
    await page.evaluate(
      o => {
        const A = window.SSApp;
        A.state().tier = o.tier;
        A.save(true);
        if (location.hash === o.hash) A.route();
        else location.hash = o.hash;
      },
      { tier, hash },
    );
    await page.waitForTimeout(250);
  };
  const txt = sel => page.locator(sel || 'main').innerText();
  const shot = n => page.screenshot({ path: path.join(OUT, 'know-' + tag + '-' + n + '.png'), fullPage: true });

  // B
  await view('manager', '#/knowme');
  ok(!(await page.locator('#km-intro').count()), tag + ': a manager does not see it');
  await view('owner', '#/settings');
  ok((await page.locator('main a[href="#/knowme"]').count()) > 0, tag + ': listed in Settings');
  await view('owner', '#/knowme');
  await page.getByRole('button', { name: 'Start' }).click();
  const tap = n =>
    page
      .locator('.kmscale button')
      .nth(n - 1)
      .click();
  await tap(5);
  await tap(5);
  ok(/Question 3 of 20/.test(await txt()), tag + ': one tap, next question');
  await page.getByRole('button', { name: '← Back' }).click();
  ok(/Question 2 of 20/.test(await txt()), tag + ': back');
  await tap(4);
  await shot('1-question');
  await page.getByRole('button', { name: 'Stop for now' }).click();
  await page.waitForTimeout(200);
  await view('owner', '#/knowme');
  await page.getByRole('button', { name: 'Keep going (2 of 20 done)' }).click();
  ok(/Question 3 of 20/.test(await txt()), tag + ': picks up where they left off');

  // C: "very me" to every question from here: two of four count backwards for most traits
  for (let i = 0; i < 18; i++) await tap(5);
  const r = await page.evaluate(() => Object.fromEntries(window.SSApp.knowMe.result().map(x => [x.id, x.score])));
  // people 5,1,5,1 = 3; warmth 4,1,5,1 = 2.75; order 5,1,5,1 = 3; calm 1,5,1,5 = 3; curious 5,1,1,1 = 2
  ok(
    r.people === 3 && r.warmth === 2.75 && r.order === 3 && r.calm === 3 && r.curious === 2,
    tag + ': scored right ' + JSON.stringify(r),
  );
  ok(/Curiosity and new ideas[\s\S]*Less of this \(2\.0 of 5\)/.test(await txt()), tag + ': shown in words');
  // a low-order, low-calm owner gets two suggestions, and one of them really changes the help level
  await page.evaluate(
    d => d.forEach(i => window.SSApp.knowMe.answer(i.id, i.trait === 'curious' ? 3 : i.rev ? 5 : 1)),
    D.ITEMS,
  );
  await view('owner', '#/knowme');
  const before = await page.evaluate(() => window.SSApp.helpLevel());
  await page.locator('#km-suggest input').click();
  const after = await page.evaluate(() => window.SSApp.helpLevel());
  ok(
    before !== after && /Reminders on this device/.test(await txt('#km-suggest')),
    tag + ': suggestions work, ' + before + ' to ' + after,
  );
  await shot('2-result');

  // D
  // "trial" only counts which screens were opened
  const leak = await page.evaluate(() =>
    /knowme/i.test(JSON.stringify(Object.assign({}, window.SSApp.state(), { trial: 0 }))),
  );
  ok(!leak, tag + ': nothing in the shared records');
  await view('staff', '#/home');
  ok(await page.evaluate(() => window.SSApp.knowMe.result() === null), tag + ': staff get nothing, even from the code');
  await view('owner', '#/knowme');
  await page.getByRole('button', { name: 'Erase my answers' }).click();
  await page.getByRole('button', { name: 'Skip it' }).click();
  ok(await page.evaluate(() => window.SSApp.knowMe.status() === 'skipped'), tag + ': erased, then skipped');
  ok(
    /startsWith\('ss-knowme-'\)/.test(fs.readFileSync(path.join(ROOT, 'app/sync.js'), 'utf8')),
    tag + ': signing out wipes it',
  );
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(wide <= 0, tag + ': nothing runs off the side');
  ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  await Promise.all([run(b, { width: 390, height: 844 }, 'phone'), run(b, { width: 1280, height: 900 }, 'desktop')]);
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
