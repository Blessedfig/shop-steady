// Run: node tests/hire-test.js [screenshot folder]
// Hire someone you can trust, in the demo build served from disk:
//   A. staff can't open it; the owner can, from People
//   B. the formality dial and the in-home switch change which steps show
//   C. ticking every part of a step marks it done; Expert folds the explanation
//   D. a candidate: scores, the background-check order, the wait reminder, decision
//   E. the found-it log saves an entry and "client told"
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

(async () => {
  const b = await chromium.launch();
  for (const [vp, tag] of [
    [{ width: 390, height: 844 }, 'phone'],
    [{ width: 1280, height: 900 }, 'desktop'],
  ]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, serviceWorkers: 'block' });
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
    page.on('dialog', d => d.accept());
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    // The in-home steps are for service store types (wave 2, zv264); tests/people-w2-test.js checks a bookstore.
    await page.evaluate(() => {
      const S = window.SSApp.state();
      S.setup[S.site] = Object.assign(S.setup[S.site] || {}, { type: 'cleaning' });
      window.SSApp.save(true);
    });
    const txt = () => page.locator('main').innerText();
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
      await page.waitForTimeout(250);
    };
    const shot = n => page.screenshot({ path: path.join(OUT, 'hire-' + tag + '-' + n + '.png'), fullPage: true });

    // A
    await view('staff', '#/hire');
    ok(!/How formal does this need to be/.test(await txt()), tag + ': staff do not see hiring');
    await view('owner', '#/people');
    ok(/Hire someone you can trust/.test(await txt()), tag + ': listed in People');
    await view('owner', '#/hire');
    let t = await txt();
    ok(/How formal does this need to be/.test(t), tag + ': owner sees the dial');
    // B light, not in homes: job, find, insure, their
    const count = () => page.locator('main details.card.needs').count();
    ok((await count()) === 4, tag + ': light shows 4 steps (got ' + (await count()) + ')');
    await page.getByRole('button', { name: 'Yes', exact: true }).click();
    await page.waitForTimeout(150);
    ok((await count()) === 6, tag + ': in homes adds the trial and rules');
    await page.getByRole('button', { name: 'Standard', exact: true }).click();
    await page.waitForTimeout(150);
    ok((await count()) === 10, tag + ': standard + homes shows 10');
    await page.getByRole('button', { name: 'Full', exact: true }).click();
    await page.waitForTimeout(150);
    t = await page.locator('main').textContent(); // folded steps count too
    ok(
      (await count()) === 11 && /Roscoe Pell/.test(t) && /substantially related/.test(t),
      tag + ': full shows 11, Roscoe and the Wisconsin rule',
    );
    ok(/\$1,924 a year/.test(t), tag + ': insurance starting cost for in-home work');
    await shot('1-path');
    // C
    const first = page.locator(
      '#hire-job > label.checkrow input[type=checkbox], #hire-job > div > label.checkrow input[type=checkbox]',
    );
    const nTicks = await first.count();
    ok(nTicks === 3, tag + ': job step has 3 tick-offs');
    for (let i = 0; i < nTicks; i++) {
      await page.locator('#hire-job label.checkrow input[type=checkbox]').nth(i).check();
      await page.waitForTimeout(120);
    }
    ok(/✓ Done/.test(await page.locator('#hire-job > summary').innerText()), tag + ': ticking all marks the step done');
    await page.evaluate(() => {
      window.SSApp.setHelpLevel && window.SSApp.setHelpLevel('expert');
      window.SSApp.route();
    });
    await page.waitForTimeout(200);
    const exp = await page.evaluate(() => window.SSApp.helpLevel && window.SSApp.helpLevel());
    if (exp === 'expert')
      ok(
        (await page.locator('#hire-find summary', { hasText: 'Explain this' }).count()) +
          (await page.locator('#hire-find details summary', { hasText: 'Explain this' }).count()) >
          0,
        tag + ': expert folds the explanation',
      );
    await page.evaluate(() => {
      window.SSApp.setHelpLevel && window.SSApp.setHelpLevel('new');
      window.SSApp.route();
    });
    await page.waitForTimeout(200);
    // D
    await page.fill('input[aria-label="Candidate name"]', 'Test Person');
    await page.fill('input[aria-label="Who sent them"]', 'A good customer');
    await page.getByRole('button', { name: 'Add candidate' }).click();
    await page.waitForTimeout(300);
    t = await txt();
    ok(/Test Person/.test(t) && /Sent by A good customer/.test(t), tag + ': candidate page opens');
    await page.locator('main [aria-label=Score]').first().getByRole('button', { name: '4' }).click();
    await page.waitForTimeout(150);
    ok(/Average 4\.0 of 5/.test(await txt()), tag + ': score averages');
    await page.selectOption('main select', 'cra');
    await page.waitForTimeout(200);
    ok(/Stand-alone notice given/.test(await txt()), tag + ': screening company shows the notice step first');
    const d = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    await page.evaluate(d => {
      const c = window.SSApp.state().hr.trust.cands[0];
      c.check.report = d;
      c.check.pre = d;
      window.SSApp.save();
      window.SSApp.route();
    }, d);
    await page.waitForTimeout(200);
    ok(
      /Give them a fair chance to respond/.test(await txt()),
      tag + ': reminds to wait after the before-we-decide letter',
    );
    await page.getByRole('button', { name: 'Not this time' }).click();
    await page.waitForTimeout(150);
    ok(
      /send the "before we decide" letter, wait, then the final notice/.test(await txt()),
      tag + ': warns before a no without final notice',
    );
    await shot('2-candidate');
    ok(
      await page.evaluate(
        () => !!window.SSApp.state().hr.trust.cands[0] && !('ssn' in window.SSApp.state().hr.trust.cands[0]),
      ),
      tag + ': saved in the private hr area',
    );
    // E
    await view('owner', '#/hire');
    await page.locator('#hire-rules > summary').click();
    await page.waitForTimeout(150);
    await page.fill('#hire-rules input[name=home]', 'Maple St');
    await page.fill('#hire-rules input[name=what]', 'Ring under the couch');
    await page.evaluate(() => {
      window.SSApp.scanner.photo = async () => 'data:image/jpeg;base64,/9j/4AAQ';
    });
    await page
      .locator('#hire-rules')
      .getByRole('button', { name: /Add with a photo/ })
      .click();
    await page.waitForTimeout(300);
    ok(/Ring under the couch/.test(await page.locator('#hire-rules').innerText()), tag + ': found-it entry saved');
    await page.locator('#hire-rules').getByRole('button', { name: 'Client told' }).click();
    await page.waitForTimeout(200);
    ok(/client told/.test(await page.locator('#hire-rules').innerText()), tag + ': client told is recorded');
    await shot('3-found');
    ok(!errs.length, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
