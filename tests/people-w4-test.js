// Run: node tests/people-w4-test.js [screenshot folder]
// Wave 4 (zv286, zv283, zv264; council r122 items 13, 14, 19, 22), in the demo store:
//   A. The invite trouble card stays through redraws until Close; Team shows "Copy invite message" for a linked
//      person who has not clocked in from their phone yet, and hides it once they have.
//   B. After "This person left", the message has "Open their leaving checklist", which opens their card in Keys and
//      access, and their access steps come first in Today's Needs you.
//   C. The floating 🧠 and ? buttons never cover the last link on a screen (phone, and 200% zoom).
//   D. Schedule: a day can be marked closed (the coverage line skips it, the day says Closed), and the Add a shift Day
//      starts on today in this week.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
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
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  // a Wednesday: part D closes the last day of the week, and on a Saturday that is the only day left
  await ctx.clock.install({ time: new Date(2026, 11, 23, 15) });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url());
    let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({
      status: 200,
      body: fs.readFileSync(f),
      contentType: types[path.extname(f)] || 'application/octet-stream',
    });
  });
  const page = await ctx.newPage();
  const errs = [],
    dialogs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', d => {
    dialogs.push(d.message());
    d.accept();
  });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(
    () => window.SSApp && window.SSShifts && window.SSAccess && document.querySelector('main .view'),
    null,
    { timeout: 60000 },
  );
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.askedCard, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const go = async (hash, tier) => {
    await page.evaluate(
      ([h, t]) => {
        SSApp.state().tier = t || 'owner';
        location.hash = h;
        SSApp.route();
      },
      [hash, tier],
    );
    await page.waitForTimeout(450);
  };
  const text = () => page.locator('main').innerText();
  const shot = async n => {
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: false });
    }
  };
  const T = await page.evaluate(() => SSApp.isoDay(new Date()));

  // ---------- A. invite trouble ----------
  await go('#/team');
  await page.waitForSelector('main .item');
  await page.evaluate(() => SSApp.showInviteTrouble('new.clerk@example.test', 'New Clerk'));
  ok((await page.locator('main .invitetrouble').count()) === 1, 'the invite trouble card shows');
  await page.evaluate(() => SSApp.route());
  await page.waitForTimeout(600);
  ok((await page.locator('main .invitetrouble').count()) === 1, 'it stays when the screen redraws (a save or a sync)');
  await page.locator('main .invitetrouble button:has-text("Close")').click();
  await page.evaluate(() => SSApp.route());
  await page.waitForTimeout(600);
  ok((await page.locator('main .invitetrouble').count()) === 0, 'Close closes it for good');
  // a linked person with no clock-in from their phone gets the invite again buttons
  await page.evaluate(() => {
    const st = SSApp.state(),
      p = st.shifts.team[st.site].find(x => x.n === 'Alex (sample)'),
      pay = (st.pay = st.pay || {});
    pay.people = pay.people || {};
    pay.people[p.id] = Object.assign(pay.people[p.id] || {}, { email: 'alex@example.test' });
    SSApp.save();
  });
  await go('#/team');
  await page.waitForSelector('main .item');
  let alex = page.locator('main .item', { hasText: 'Alex (sample)' }).first();
  ok(
    (await alex.locator('button:has-text("Copy invite message")').count()) === 1,
    'Team: "Copy invite message" on a linked person not on their phone yet',
  );
  ok(/Signed in already\? Then there is nothing to do/.test(await alex.innerText()), 'and it never claims to know whether they signed in');
  if (OUT) await alex.screenshot({ path: path.join(OUT, 'w4-invite.png') });
  await page.evaluate(() => {
    const st = SSApp.state(),
      L = (st.shifts.punches[st.site] = st.shifts.punches[st.site] || []);
    L.push({
      id: 'w4p',
      pid: 'x',
      who: 'Alex (sample)',
      in: new Date(Date.now() - 36e5).toISOString(),
      out: new Date().toISOString(),
      brk: 0,
      via: 'phone',
      by: 'alex@example.test',
    });
    SSApp.save();
  });
  await go('#/team');
  await page.waitForSelector('main .item');
  alex = page.locator('main .item', { hasText: 'Alex (sample)' }).first();
  ok(
    (await alex.locator('button:has-text("Copy invite message")').count()) === 0,
    'gone once they have clocked in from their own phone',
  );

  // ---------- B. leaving checklist link, and Today ----------
  let item = page.locator('main .item', { hasText: 'Sam (sample)' }).first();
  await item.locator('button:has-text("This person left")').click();
  await page.waitForTimeout(250);
  await item.locator('.leaveform button:has-text("Today, right now")').click();
  await page.waitForTimeout(900);
  const btn = page.locator('#toasttray button:has-text("Open their leaving checklist")');
  ok((await btn.count()) === 1, 'the "left" message has Open their leaving checklist');
  await shot('w4-left-toast');
  await btn.click();
  await page.waitForTimeout(900);
  ok(/^#\/access\/leave-sam/.test(await page.evaluate(() => location.hash)), 'it opens their card in Keys and access');
  ok((await page.locator('#acc-leave-sam').count()) === 1, 'and their leaving card is on the page');
  await go('#/team');
  await page.waitForSelector('main .goneppl');
  ok(
    (await page.locator('main .goneppl a[href="#/access/leave-sam"]').count()) === 1,
    'People who left links to their leaving checklist',
  );
  const first = await page.evaluate(() => (SSAreas.needsList()[0] || {}).t || '');
  ok(/^Sam left: \d+ access step/.test(first), 'Today: their access steps come first in Needs you (' + first + ')');
  await go('#/home');
  const hide = page.locator('main button:has-text("Hide the quick start")');
  if (await hide.count()) {
    await hide.click();
    await page.waitForTimeout(500);
  }
  const top = await page
    .locator('main .card.needs .needlist li')
    .first()
    .innerText()
    .catch(
      async () =>
        'none; nx: ' +
        (await page.evaluate(() => JSON.stringify(SSRamp.next ? SSRamp.next() : null))) +
        ' main: ' +
        (await text()).slice(0, 900).replace(/\n/g, ' / '),
    );
  ok(/Sam left/.test(top), 'and Today shows it at the top of Needs you (' + top.replace(/\n/g, ' ') + ')');

  // ---------- C. the floating buttons never cover the last link ----------
  const clear = async (hash, label, none) => {
    await go(hash);
    await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1400); // the buttons step back after scrolling stops
    const r = await page.evaluate(() => {
      const fabs = [...document.querySelectorAll('.fab,.notefab')]
        .filter(
          f =>
            f.getClientRects().length &&
            getComputedStyle(f).opacity > 0.5 &&
            getComputedStyle(f).visibility !== 'hidden',
        )
        .map(f => f.getBoundingClientRect());
      const els = [...document.querySelectorAll('main a, main button, main summary')].filter(
        x => x.getClientRects().length && (!x.checkVisibility || x.checkVisibility({ visibilityProperty: true })),
      );
      const hit = els.filter(l => {
        const b = l.getBoundingClientRect();
        return fabs.some(f => b.right > f.left && b.left < f.right && b.bottom > f.top && b.top < f.bottom);
      });
      const last = els[els.length - 1],
        b = last.getBoundingClientRect(),
        at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return {
        fabs: fabs.length,
        hit: hit.map(x => x.textContent.trim().slice(0, 30)),
        last: last.textContent.trim().slice(0, 40),
        tap: !!at && (at === last || last.contains(at)),
      };
    });
    ok(
      (none || r.fabs > 0) && !r.hit.length && r.tap,
      label +
        ': nothing under the floating buttons, last link "' +
        r.last +
        '" can be tapped' +
        (r.hit.length ? ' (covered: ' + r.hit.join(', ') + ')' : ''),
    );
  };
  for (const h of ['#/home', '#/team', '#/people', '#/schedule']) await clear(h, 'phone ' + h);
  await shot('w4-bottom-phone');
  // the store tablet's PIN screen ("No PIN yet?" was covered)
  await page.evaluate(() => {
    localStorage.setItem('shop-steady-kiosk', SSApp.state().site);
    document.body.classList.add('kiosk');
  });
  await clear('#/kiosk', 'store tablet PIN screen', true);
  await shot('w4-bottom-kiosk');
  await page.evaluate(() => {
    localStorage.removeItem('shop-steady-kiosk');
    document.body.classList.remove('kiosk');
  });
  await page.setViewportSize({ width: 195, height: 422 }); // a 390 phone at 200% zoom
  for (const h of ['#/home', '#/team', '#/schedule']) await clear(h, '200% zoom ' + h);
  await shot('w4-bottom-zoom');
  await page.setViewportSize({ width: 390, height: 844 });

  // ---------- D. schedule: closed day and Day picker ----------
  await go('#/schedule');
  await page.waitForSelector('main form input[name=rep]');
  ok(
    (await page.locator('main form input[name=rep]:checked').evaluateAll(l => l.map(b => b.value).join(','))) === '',
    'Add a shift: no day is ticked until you tick one (w23)',
  );
  // mark the last day of this week that is today or later closed
  const target = await page.evaluate(() => {
    const t = SSApp.isoDay(new Date());
    return SSApp.addDays(t, 6 - new Date(t + 'T12:00:00').getDay());
  });
  await page.evaluate(d => {
    const st = SSApp.state();
    st.shifts.sched[st.site] = st.shifts.sched[st.site].filter(s => s.date !== d);
    SSApp.save();
  }, target);
  await go('#/schedule');
  await page.waitForSelector('main .covered');
  const dayCard = () => page.locator('main .grid.g3 > .card').nth(6);
  ok(
    /Nobody yet/.test(await page.locator('main .covered').innerText()),
    'with nobody on the last day, the coverage line says so',
  );
  await dayCard().locator('button.closetoggle').click();
  await page.waitForTimeout(500);
  const cov = await page
    .locator('main .covered')
    .innerText()
    .catch(() => '');
  const shut = await page.evaluate(d => !!SSApp.state().shifts.closed[SSApp.state().site][d], target);
  ok(shut && /Closed/.test(await dayCard().innerText()), 'the day is marked closed and says Closed');
  ok(
    /Closed: /.test(cov) &&
      !new RegExp(
        'Nobody yet:[^.]*' + (await page.evaluate(d => SSApp.fmtDate(d).replace(/, \d{4}$/, ''), target)),
      ).test(cov.split('Closed:')[0]),
    'the coverage line skips it and names it as closed (' + cov + ')',
  );
  ok(
    /\(closed\)/.test(await page.locator('main form fieldset.repeaton label').nth(6).innerText()),
    'the day boxes mark it (closed)',
  );
  await shot('w4-schedule-closed');
  await dayCard().locator('button.closetoggle').click();
  await page.waitForTimeout(500);
  ok(
    !(await page.evaluate(d => !!SSApp.state().shifts.closed[SSApp.state().site][d], target)),
    'Open this day after all takes it back',
  );

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
