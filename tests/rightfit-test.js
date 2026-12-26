// Run: node tests/rightfit-test.js [screenshot folder]
// Who fits which job, in the demo build served from disk:
//   A. the content: every job complete, weights add up to 100, the questionnaire capped
//   B. staff can't open it; picking a job sets its freedom, and changing that changes the questions
//   C. the job's questions join the interview sheet; a candidate's parts add up by weight
//   D. the questionnaire is off at the start; switched on it counts 10 of 100 and shows on the candidate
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
require('../app/rightfit-data.js');
const D = global.window.SSFitData;
for (const j of D.JOBS) {
  const sum = Object.values(j.w).reduce((a, b) => a + b, 0);
  ok(
    sum === 100 && D.FREE[j.free] && D.LEARN[j.learn] && j.need.length === 3 && j.qs.length === 2 && j.traits.length,
    j.id + ': complete, weights add to ' + sum,
  );
}
ok(D.QUIZ_MAX <= 10, 'the questionnaire never counts for more than 10');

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
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSApp.rightFit && document.querySelector('main .view'));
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
  const shot = n => page.screenshot({ path: path.join(OUT, 'fit-' + tag + '-' + n + '.png'), fullPage: true });

  // B
  await view('staff', '#/rightfit');
  ok(!(await page.locator('.fitjob').count()), tag + ': staff do not see it');
  await view('owner', '#/hire');
  await page.locator('main a[href="#/rightfit"]').first().click();
  await page.waitForTimeout(250);
  ok((await page.locator('.fitjob').count()) === D.JOBS.length, tag + ': opens from the hiring steps with every job');
  await page.locator('[data-job=runner]').click();
  ok(/This is the job for a person like you/.test(await txt('#fit-free')), tag + ': running it asks for a builder');
  await page.locator('[data-job=counter]').click();
  ok(/likes a steady day/.test(await txt('#fit-free')), tag + ': the counter asks for someone steady');
  ok(/two years from now/.test(await txt('#fit-who')), tag + ': asks what they want in two years');
  await page.locator('#fit-free').getByRole('button', { name: 'Make small calls' }).click();
  ok(!/two years from now/.test(await txt('#fit-who')), tag + ': more freedom, other questions');
  await page.locator('#fit-free').getByRole('button', { name: 'Follow the plan' }).click();
  ok(
    /40 of 100/.test(await txt('#fit-weights')) && !/questionnaire/.test(await txt('#fit-weights')),
    tag + ': interview counts most, no questionnaire',
  );
  await shot('1-counter');

  // C
  await view('owner', '#/hire');
  await page.fill('input[aria-label="Candidate name"]', 'Pat Example');
  await page.getByRole('button', { name: 'Add candidate' }).click();
  await page.waitForTimeout(250);
  ok(/It is slow for two hours/.test(await txt()), tag + ": the job's questions are on the candidate page");
  const five = page.locator('main [aria-label=Score]');
  for (const i of [0, 1]) await five.nth(i).getByRole('button', { name: '5' }).click();
  const part = (name, n) =>
    page
      .locator('#fit-card')
      .getByRole('group', { name: name + ' score' })
      .getByRole('button', { name: String(n) })
      .click();
  await part('Tryout', 3);
  ok(
    /4\.1 of 5 so far\. Still to score: references, résumé/.test(await txt('#fit-card')),
    tag + ': adds up so far, and says what is missing',
  );
  await part('References', 4);
  await part('Résumé', 1);
  // 5x40 + 3x30 + 4x20 + 1x10 = 380
  ok(/3\.8 of 5\./.test(await txt('#fit-card')), tag + ': 3.8 by weight');
  ok(
    !(await page
      .locator('#fit-card')
      .getByRole('group', { name: /questionnaire/ })
      .count()),
    tag + ': no questionnaire score',
  );
  await shot('2-candidate');

  // D
  await view('owner', '#/rightfit');
  ok(/Pat Example[\s\S]*3\.8 of 5/.test(await txt('#fit-cands')), tag + ': listed with people up for this job');
  await page
    .locator('#fit-tests')
    .getByRole('button', { name: /Count it/ })
    .click();
  ok(/36 of 100[\s\S]*10 of 100/.test(await txt('#fit-weights')), tag + ': the questionnaire takes 10 of 100');
  await page.locator('#fit-cands a').click();
  await page.waitForTimeout(250);
  await part('Personality questionnaire', 5);
  // 380 x 0.9 + 5x10 = 392
  ok(/3\.9 of 5\./.test(await txt('#fit-card')), tag + ': 3.9 with the questionnaire');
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
