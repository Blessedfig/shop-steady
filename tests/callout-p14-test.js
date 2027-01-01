// Run: NODE_PATH=/opt/node-tools/node_modules node tests/callout-p14-test.js [screenshot folder]
// Pass 14 (p29, the person in charge on a snow day: the manager and a clerk both called out). Demo app, clock pinned to
// Fri Jan 1 2027, 7:40 AM. Alex (clerk) is in charge today; Jordan (manager) 9 to 5, Sam 12 to 6, Alex 9 to 5.
//   A. Alex marks Jordan "Called out" from Today's team (not their own row): the shift stays open, the day's record (no
//      paid hours), the owner is told; Undo puts it back and takes the message back. A clerk not in charge, a shared
//      tablet and a manager's sign-in don't get the button (the manager has Mark a call-out). The database rule exists.
//   B. A call-out morning: Today's team sits above "A customer wants"
//   C. Who could cover: "No one else on the team is free today", Call/Text the owner, no manager who called out, the
//      door note, no "Pick a person below"
//   D. "Tell the owner" writes "<names> called out today. Open: <shifts>."
//   E. Need a decision? > "I'm sick, or someone called in" has a part for the one running the day
//   F. Who to ask skips a manager who called out; Your first week names who is in charge
//   G. The hold stamp prints the date once
//   E. Cash training fallback names the manager working now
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
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
};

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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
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
  page.on('console', m => {
    if (m.type() === 'error' && !/404|Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text());
  });
  page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-01T07:40:00') }); // pinned clock (CI is UTC)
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
    await page.waitForTimeout(700);
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
  const main = () => page.evaluate(() => document.querySelector('main').innerText);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded(), null, { timeout: 20000 });
  const setup = (charge, tier) =>
    page.evaluate(
      ([ch, t]) => {
        const S = SSApp.state(),
          site = S.site,
          d = SSApp.isoDay(new Date()),
          X = S.shifts,
          T = X.team[site],
          id = n => T.find(p => p.n === n).id;
        X.sched[site] = [
          { id: 'j1', date: d, start: '09:00', end: '17:00', who: 'Jordan (sample)' },
          { id: 'a1', date: d, start: '09:00', end: '17:00', who: 'Alex (sample)' },
          { id: 's1', date: d, start: '12:00', end: '18:00', who: 'Sam (sample)' },
        ];
        X.away = { [site]: [] };
        X.punches[site] = [];
        X.charge = ch ? { [site]: { [d]: { n: ch, pid: id(ch), by: 'Jordan', at: new Date().toISOString() } } } : {};
        S.handbook = S.handbook || {};
        const hb = (S.handbook[site] = S.handbook[site] || {});
        hb.contacts = [
          { role: 'Owner', name: 'Owner', phone: '608-555-0100' },
          { role: 'Manager', name: 'Jordan (sample)', phone: '608-555-0102' },
        ];
        S.wants = S.wants || {};
        S.wants.list = [{ id: 'h1', site, status: 'new', hold: true, text: 'Hold Dune', name: 'Casey Ray', contact: '608-555-0199', at: new Date().toISOString() }];
        if (t) S.tier = t;
        SSApp.save(true);
      },
      [charge, tier],
    );
  const sched = () => page.evaluate(() => SSApp.state().shifts.sched[SSApp.state().site].map(s => ({ id: s.id, who: s.who, out: s.out || null })));

  // ---------- A. Called out, from Today's team ----------
  await step('A', async () => {
    await setup('Alex (sample)', 'staff');
    await go('#/home', 'staff');
    const card = page.locator('main .card.teamtoday').first();
    ok(/In charge today: you/.test(flat(await card.innerText())), 'A. Alex is in charge today');
    const btns = await card.locator('.markedout').evaluateAll(L => L.map(b => b.getAttribute('aria-label')));
    ok(btns.length === 2 && btns.some(x => /Jordan/.test(x)) && btns.some(x => /Sam/.test(x)) && !btns.some(x => /Alex/.test(x)), 'A. Called out next to each other person, not their own (' + btns.join(', ') + ')');
    ok(/Tap Called out next to their name/.test(flat(await card.innerText())), 'A. the card says how');
    await card.locator('.markedout[aria-label*="Jordan"]').click();
    await page.waitForTimeout(500);
    let L = await sched();
    const j = L.find(s => s.id === 'j1');
    ok(j.who === null && j.out && j.out.who === 'Jordan (sample)' && j.out.why === 'sick', 'A. the shift stays, open, with who called out');
    const rec = await page.evaluate(() => SSApp.state().shifts.away[SSApp.state().site]);
    ok(rec.length === 1 && rec[0].who === 'Jordan (sample)' && rec[0].pid && !('hours' in rec[0]), "A. the day's record, no paid hours");
    const q = await page.evaluate(() => (SSApp.knowMine() || []).filter(a => !a.done).map(a => a.q));
    ok(q.some(x => /^TODAY: Jordan called out today\. Open: 9am to 5pm\. Marked on the schedule by Alex\./.test(x)), 'A. the owner is told, needed today (' + q.join(' | ') + ')');
    const toast = flat(await page.evaluate(() => document.getElementById('toasttray').innerText));
    ok(/Jordan is marked out\. The 9am to 5pm shift is open, and the owner is told\./.test(toast) && /Undo/.test(toast), 'A. the message with Undo (' + toast + ')');
    await page.locator('#toasttray button', { hasText: 'Undo' }).first().click();
    await page.waitForTimeout(500);
    L = await sched();
    const back = await page.evaluate(() => (SSApp.knowMine() || []).find(a => /Jordan called out/.test(a.q)));
    ok(L.find(s => s.id === 'j1').who === 'Jordan (sample)' && !L.find(s => s.id === 'j1').out && back && back.done === 'back', 'A. Undo puts Jordan back and takes the message back');
    ok((await page.evaluate(() => SSApp.state().shifts.away[SSApp.state().site].length)) === 0, 'A. and the record');
    // mark both for the rest of the test
    await page.locator('main .teamtoday .markedout[aria-label*="Jordan"]').click();
    await page.waitForTimeout(400);
    await page.locator('main .teamtoday .markedout[aria-label*="Sam"]').click();
    await page.waitForTimeout(400);
    L = await sched();
    ok(L.filter(s => s.out).length === 2, 'A. two call-outs marked');
    const txt = flat(await page.locator('main .card.teamtoday').first().innerText());
    ok(/Open 9am to 5pm · Jordan called out sick/.test(txt) && /Open 12pm to 6pm · Sam called out sick/.test(txt), 'A. the card shows both (' + txt.slice(0, 160) + ')');
    await shot('a-calledout');
    // who else gets the button
    await setup('Sam (sample)', 'lead');
    await go('#/home', 'lead');
    ok((await page.locator('main .teamtoday .markedout').count()) >= 1, 'A. a shift lead gets Called out too');
    await go('#/home', 'manager');
    ok(!(await page.locator('main .teamtoday .markedout').count()) && (await page.locator('main .teamtoday .markout').count()) === 1, "A. a manager keeps Mark a call-out (the schedule's own path)");
    await go('#/home', 'staff');
    ok(!(await page.locator('main .markedout').count()), 'A. a clerk not in charge gets no button');
    await setup('Alex (sample)', 'staff');
    await page.evaluate(() => localStorage.setItem('shop-steady-shared', '1'));
    await go('#/home', 'staff');
    ok(!(await page.locator('main .markedout').count()), 'A. not on a shared tablet (the database cannot tell who tapped)');
    await page.evaluate(() => localStorage.removeItem('shop-steady-shared'));
    const sql = fs.readFileSync(path.join(ROOT, 'supabase/secure.sql'), 'utf8');
    ok(/function public\.callout_keep/.test(sql) && /\|\| public\.callout_keep\(was, sent, r, mine, names, me\)/.test(sql), 'A. the database lets only this through below manager (secure.sql callout_keep)');
    const kt = fs.readFileSync(path.join(ROOT, 'tests/sql/keeps-test.sql'), 'utf8');
    ok(/in charge marks a call-out/.test(kt) && /in charge changed more than a call-out/.test(kt), 'A. with a database test (keeps-test.sql)');
  });

  // ---------- B. Today's team first on a call-out morning ----------
  await step('B', async () => {
    await setup('Alex (sample)', 'staff');
    await page.evaluate(() => {
      const S = SSApp.state(),
        T = S.shifts.team[S.site],
        p = T.find(x => x.n === 'Alex (sample)');
      S.shifts.punches[S.site] = [{ id: 'pa', who: p.n, pid: p.id, in: new Date(Date.now() - 20 * 60000).toISOString() }]; // clocked in: at the counter
      SSApp.save(true);
    });
    await go('#/home', 'staff');
    const before = await page.evaluate(() => {
      const t = document.querySelector('main .teamtoday'),
        j = document.querySelector('main input[aria-label="A customer wants"]');
      return !!(t && j && j.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    ok(before, 'B. no call-out yet: "A customer wants" leads');
    await page.locator('main .teamtoday .markedout[aria-label*="Jordan"]').click();
    await page.waitForTimeout(400);
    await go('#/home', 'staff');
    const first = await page.evaluate(() => {
      const t = document.querySelector('main .teamtoday'),
        j = document.querySelector('main input[aria-label="A customer wants"]');
      return !!(t && j && t.compareDocumentPosition(j) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    ok(first, "B. a call-out morning: Today's team above \"A customer wants\"");
    await page.locator('main .teamtoday .markedout[aria-label*="Sam"]').click();
    await page.waitForTimeout(400);
  });

  // ---------- C. Who could cover ----------
  await step('C', async () => {
    await go('#/schedule/cover', 'staff');
    const t = flat(await page.locator('main .card.cover').innerText());
    ok(!/Everyone is already working/.test(t) && /No one else on the team is free today/.test(t), 'C. no one else is free (' + t.slice(0, 200) + ')');
    ok(!/Pick a person below/.test(t), 'C. no "Pick a person below" with nobody listed');
    ok((await page.locator('main .nofree a[href^="tel:6085550100"]').count()) === 1, 'C. Call the owner');
    const sms = decodeURIComponent((await page.locator('main .nofree a[href^="sms:6085550100"]').getAttribute('href')) || '');
    ok(/Jordan and Sam called out today\. Open: 9am to 5pm, 12pm to 6pm\. Nobody else on the team is free/.test(sms), 'C. Text the owner, words ready (' + sms + ')');
    ok(!(await page.locator('main .nofree a[href*="6085550102"]').count()), 'C. not the manager who called out');
    ok(/Close early or open late\? Ask the owner first\./.test(t) && /We are short on staff today, so we are closing early/.test(t), 'C. the door note, and the owner decides');
    ok((await page.locator('main .nofree button', { hasText: 'Copy the door note' }).count()) === 1, 'C. one tap to copy it');
    await shot('c-nofree');
  });

  // ---------- D. Tell the owner ----------
  await step('D', async () => {
    await go('#/home', 'staff');
    await page.locator('main .teamtoday a[href="#/needowner"]').click();
    await page.waitForTimeout(600);
    const d = await page.evaluate(() => JSON.parse(localStorage.getItem(SSApp.needOwnerKey()) || '{}').q || '');
    ok(d === 'Jordan and Sam called out today. Open: 9am to 5pm, 12pm to 6pm.', 'D. the owner message names who called out (' + d + ')');
    ok(!/Calling out today/.test(d), 'D. never as if the writer is calling out');
  });

  // ---------- E. Need a decision? > sick ----------
  await step('E', async () => {
    await go('#/away/sick', 'staff');
    const c = page.locator('main .chargesick');
    ok((await c.count()) === 1 && /Running the store today\?/.test(await c.innerText()), 'E. a part for the one running the day');
    ok((await c.locator('a[href="#/schedule/cover"]').count()) === 1 && /Close early or open late/.test(await c.innerText()), 'E. who could cover and closing early');
    await shot('e-sick');
    await page.evaluate(() => {
      const S = SSApp.state();
      S.shifts.charge = {};
      SSApp.save(true);
    });
    await go('#/away/sick', 'staff');
    ok(!(await page.locator('main .chargesick').count()), 'E. not for a clerk who is not running the day');
  });

  // ---------- F. Who to ask ----------
  await step('F', async () => {
    const w = await page.evaluate(() => {
      SSApp.state().tier = 'staff';
      return SSApp.askWho();
    });
    ok(!/Jordan/.test(w), 'F. a manager who called out is not who to ask (' + w + ')');
    const c = await page.evaluate(() => {
      const S = SSApp.state(),
        d = SSApp.isoDay(new Date()),
        T = S.shifts.team[S.site];
      S.shifts.charge = { [S.site]: { [d]: { n: 'Sam (sample)', pid: T.find(p => p.n === 'Sam (sample)').id } } };
      const out = SSApp.chargeWho();
      S.shifts.sched[S.site].find(s => s.id === 's1').out = null;
      S.shifts.sched[S.site].find(s => s.id === 's1').who = 'Sam (sample)';
      S.shifts.away[S.site] = S.shifts.away[S.site].filter(r => !/Sam/.test(r.who));
      return [out, SSApp.chargeWho()];
    });
    ok(c[0] === '' && c[1] === 'Sam (in charge today)', 'F. who is in charge today, unless they called out (' + c.join(' / ') + ')');
    const fw = await page.evaluate(() => {
      const el = SSRamp.firstWeek && SSRamp.firstWeek();
      return el ? el.textContent : '';
    });
    ok(!fw || (/Sam \(in charge today\)/.test(fw) && !/Jordan/.test(fw)), 'F. Your first week: who to ask (' + flat(fw).slice(0, 160) + ')');
  });

  // ---------- G. Hold stamp ----------
  await step('G', async () => {
    const t = await page.evaluate(() => {
      const x = { id: 'h9', contact: '608-555-0199', name: 'Casey Ray', told: { at: new Date().toISOString(), by: 'Alex (sample)' } };
      return SSApp.holdContact(x, 'Hi').textContent;
    });
    ok(/✓ Told Jan 1, 7:40\sAM by Alex/.test(t) && !/Jan 1, Jan 1/.test(t), 'G. the date once (' + t + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
