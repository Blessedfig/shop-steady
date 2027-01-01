// Run: NODE_PATH=/opt/node-tools/node_modules node tests/safe-p14-test.js [screenshot folder]
// fixp14-safe (p32: a 19-year-old clerk alone on a Sunday, an angry customer and a suspected shoplifter). Demo app on
// a phone (390 wide), store time America/Chicago, clock pinned to Sun Jan 3 2027, 3 PM there (closing part):
//   A. Ask the app: her own words for theft ("put a book in their bag", shoplifter, stole, thief, walked out without
//      paying) get the theft steps first, the theft lesson (#/lesson/caught) and I need the owner; never "Not sure"
//   B. Ask the app: yelling / rude / swearing get the rude-customer page; "I'm shaken" gets "You did nothing wrong", no
//      lessons; near-misses (a coworker was rude, a bag, anxious about taxes) don't
//   C. Need a decision? search: theft and yelling words lead with the safety answer; no match says "Nothing found"
//      with I need the owner
//   D. The refund screen links "Customer upset or yelling?"; the theft lesson opens
//   E. The theft note: a hint what to write; "stole… I think it was <Name>" gets one gentle check (Change it / Save as
//      it is), a plain note saves at once
//   F. Clock out's closing list stays open across a redraw (same rows, marks kept) until Clock out or Not yet
//   G. Start meal break: the message at the top has "Undo the break", which takes it off
//   H. Clock-out after a theft note today: one kind line
//   I. Front desk doesn't see "Someone's clock-in from an earlier day is still open"; the owner is still told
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
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', timezoneId: 'America/Chicago' });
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
  await page.clock.install({ time: new Date('2027-01-03T21:00:00Z') }); // Sun Jan 3, 3 PM in Chicago (CI is UTC)
  const shot = n => (OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null);
  const step = async (n, fn) => {
    try {
      await fn();
    } catch (e) {
      ok(false, n + ' threw: ' + String(e.message || e).split('\n').slice(0, 3).join(' '));
    }
  };
  const flat = t => String(t || '').replace(/\s+/g, ' ').trim();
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
  const ask = (tier, q) =>
    page.evaluate(
      async ([t, q]) => {
        SSApp.state().tier = t;
        const r = await SSJune.answer(q);
        return { t: r.t || '', acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : (a[1] && a[1].href) || '']), list: (r.list || []).map(x => x.href || '') };
      },
      [tier, q],
    );
  const kiosk = (on, who) =>
    page.evaluate(
      ([on, w]) => {
        const S = SSApp.state();
        if (on) {
          localStorage.setItem('shop-steady-kiosk', S.site);
          document.body.classList.add('kiosk');
          S.kioskWho = w ? Object.assign({ at: Date.now(), since: Date.now() }, w) : null;
        } else {
          localStorage.removeItem('shop-steady-kiosk');
          document.body.classList.remove('kiosk');
          S.kioskWho = null;
        }
        SSApp.save(true);
      },
      [on, who],
    );
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && window.SSShifts && document.querySelector('main .view'), null, { timeout: 60000 });
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.safeTopic && window.SSJune, null, { timeout: 20000 });
  await page.evaluate(() => SSShifts.ensure());
  const P = await page.evaluate(async () => {
    const S = SSApp.state(),
      site = S.site;
    if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert');
    const st = S.shifts.team[site].filter(p => !p.left && !p.leaving && p.tier === 'staff');
    st[0].pinHash = await SSShifts.hashPin(site, '2580');
    if (SSApp.tillSeedDemo) SSApp.tillSeedDemo();
    st.forEach(p => {
      S.till.trained[p.n] = new Date().toISOString();
    });
    S.till.sites[site].sessions = [];
    S.shifts.punches[site] = [];
    S.shifts.sched[site] = [];
    SSApp.save(true);
    const mg = S.shifts.team[site].find(p => !p.left && p.tier === 'manager') || {};
    return { id: st[0].id, n: st[0].n, id2: st[1].id, n2: st[1].n, idM: mg.id, nM: mg.n };
  });

  // ---------- A. theft in her own words ----------
  await step('A', async () => {
    for (const q of ['i think someone put a book in their bag what do i do', 'shoplifter', 'someone stealing', 'a kid stole a manga', 'is that guy a thief', 'someone walked out without paying', 'he pocketed a bookmark']) {
      const r = await ask('staff', q);
      ok(/^🕵️ I think someone is stealing\n/.test(r.t) && /1\. Never block, grab, chase, search or accuse anyone\./.test(r.t) && !/Not sure/.test(r.t), 'A. "' + q + '": the theft steps first (' + flat(r.t).slice(0, 60) + ')');
      ok(r.acts.some(a => a[1] === '#/lesson/caught' && /^Lesson: .+ \(\d min\)$/.test(a[0])) && !r.acts.some(a => /wantbook/.test(a[1])) && r.acts.some(a => a[1] === '#/needowner'), 'A. "' + q + '": the theft lesson + I need the owner, no special-order lesson');
    }
  });

  // ---------- B. yelling, rude, shaken ----------
  await step('B', async () => {
    for (const q of ['customer is yelling at me what do i say', 'rude customer', 'a man is swearing at me', 'the customer is so upset']) {
      const r = await ask('staff', q);
      ok(/^😣 A customer is rude or yelling at me\nSorry that happened\. You did nothing wrong\./.test(r.t) && r.acts.some(a => a[1] === '#/away/rudeme'), 'B. "' + q + '": the rude-customer page (' + flat(r.t).slice(0, 50) + ')');
    }
    const rf = await ask('staff', 'customer is yelling and wants a refund');
    ok(rf.acts.some(a => a[1] === '#/away/refund' && /^Also: /.test(a[0])), 'B. "…and wants a refund": the refund is one tap away too');
    for (const q of ['im really shaken up after all that', "I'm scared", 'rough day, i was crying']) {
      const r = await ask('staff', q);
      ok(/^Sorry\. That sounds hard\. You did nothing wrong\./.test(r.t) && r.acts.some(a => a[1] === '#/away/rudeme') && r.acts.some(a => a[1] === '#/needowner') && !r.acts.concat(r.list.map(x => ['', x])).some(a => /lesson/.test(a[1])), 'B. "' + q + '": kind words, the rough-moment page and the owner, no lessons');
    }
    const cw = await ask('staff', 'a coworker was rude to me');
    ok(!/^😣/.test(cw.t), 'B. "a coworker was rude to me" is not the customer page');
    const bag = await ask('staff', 'customer wants a bag');
    ok(!/stealing/.test(bag.t), 'B. "customer wants a bag" is not theft');
    const tx = await ask('owner', 'im anxious about taxes');
    ok(!/did nothing wrong/.test(tx.t), 'B. "anxious about taxes" is not the shaken answer');
  });

  // ---------- C. Need a decision? search ----------
  await step('C', async () => {
    await go('#/away', 'staff');
    const find = page.locator('main input[type=search]');
    const vis = () => page.evaluate(() => [...document.querySelectorAll('main .sit-grid button')].filter(x => !x.hidden).map(x => x.dataset.sit));
    for (const q of ['shoplifter', 'someone stealing', 'stole', 'thief', 'i think someone put a book in their bag']) {
      await find.fill(q);
      await page.waitForTimeout(150);
      const v = await vis(),
        lead = await page.locator('main .safelead').innerText().catch(() => '');
      ok(v.includes('theft') && v.length <= 2 && /Safety steps first/.test(lead) && (await page.locator('main .safelead a[href="#/away/theft"]').count()) === 1, 'C. "' + q + '": the theft answer leads (' + v.join(',') + ')');
    }
    await find.fill('customer yelling');
    await page.waitForTimeout(150);
    ok((await vis()).includes('rudeme') && (await page.locator('main .safelead a[href="#/away/rudeme"]').count()) === 1, 'C. "customer yelling": the rude-customer answer leads');
    await find.fill('zzqx');
    await page.waitForTimeout(150);
    const none = await page.locator('main p.msg[role=status]:not([hidden])').first().innerText();
    ok(/^Nothing found\./.test(none) && (await page.locator('main p.msg[role=status]:not([hidden]) a[href="#/needowner"]').count()) === 1, 'C. no match: "Nothing found" and I need the owner (' + flat(none).slice(0, 40) + ')');
    await shot('safe-p14-c-none');
  });

  // ---------- D. refund link, lesson ----------
  await step('D', async () => {
    await go('#/away/refund', 'staff');
    ok((await page.locator('main .upsetlink a[href="#/away/rudeme"]').count()) === 1, 'D. the refund screen has "Customer upset or yelling?"');
    await go('#/lesson/caught', 'staff');
    ok(/When someone pockets something/.test(await page.locator('main').innerText()), 'D. #/lesson/caught opens the theft lesson');
  });

  // ---------- E. the theft note ----------
  await step('E', async () => {
    await go('#/away/theft', 'staff');
    ok(/What you saw: item, time, what they looked like, which way they went, what you did\. Don't guess names or write "stole"\./.test(await page.locator('main .fairhint').innerText()), 'E. the note box says what to write');
    const n0 = await page.evaluate(() => SSApp.state().handbook[SSApp.state().site].awayLog.length);
    const box = page.locator('main input[placeholder="Write down what happened (optional)"]');
    await box.fill('Guy in red jacket stole a hardcover. I think it was Jake from the high school.');
    await page.locator('main button', { hasText: 'Save note' }).click();
    await page.waitForTimeout(200);
    const ask1 = await page.locator('main .fairask').innerText();
    ok(/Write what you saw, not who you think it was\./.test(ask1) && (await page.evaluate(() => SSApp.state().handbook[SSApp.state().site].awayLog.length)) === n0, 'E. "stole… it was Jake": one gentle check, not saved yet');
    await shot('safe-p14-e-check');
    await page.locator('main .fairask button', { hasText: 'Change it' }).click();
    await box.fill('2:40 PM, man in a red jacket, about 30, put a hardcover in his bag and left toward Main St. I asked if I could ring it up.');
    await page.locator('main button', { hasText: 'Save note' }).click();
    await page.waitForTimeout(200);
    const L = await page.evaluate(() => SSApp.state().handbook[SSApp.state().site].awayLog.filter(x => x.sit === 'theft').map(x => x.note));
    ok(L.length === 1 && /red jacket, about 30/.test(L[0]) && (await page.locator('main .notewhere').count()) === 1, 'E. a note of what she saw saves at once, with "Written down"');
    await go('#/away/theft', 'staff');
    await page.locator('main input[placeholder="Write down what happened (optional)"]').fill('The thief was probably Sam');
    await page.locator('main .row:has(input[placeholder="Write down what happened (optional)"]) button').click();
    await page.waitForTimeout(150);
    await page.locator('main .fairask button', { hasText: 'Save as it is' }).click();
    await page.waitForTimeout(150);
    ok((await page.evaluate(() => SSApp.state().handbook[SSApp.state().site].awayLog.filter(x => x.sit === 'theft').length)) === 2, 'E. "Save as it is" saves it (a check, never a block)');
  });

  // ---------- F. the closing list stays open ----------
  const key = await page.evaluate(() => SSApp.state().site + ':2027-01-03');
  const clockIn = id =>
    page.evaluate(
      ([P, id]) => {
        const S = SSApp.state();
        S.shifts.punches[S.site] = [{ id, pid: P.id, who: P.n, in: new Date(Date.now() - 3 * 36e5).toISOString(), out: null, brk: 0, via: 'tablet' }];
        SSApp.save(true);
      },
      [P, id],
    );
  const outOf = id => page.evaluate(id => (SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === id) || {}).out || null, id);
  await step('F', async () => {
    await page.evaluate(
      ([k, P]) => {
        const S = SSApp.state();
        S.shifts.checks[k] = {};
        S.handbook[S.site].awayLog = S.handbook[S.site].awayLog.filter(x => x.sit !== 'theft');
        // fixp18 (p41 #3): the closing list at clock-out is for the closer only: today's last shift is theirs
        S.shifts.sched[S.site] = (S.shifts.sched[S.site] || []).concat([{ id: 'p14close', date: SSApp.isoDay(new Date()), start: '10:00', end: '17:00', who: P.n }]);
        SSApp.save(true);
      },
      [key, P],
    );
    await clockIn('p14f');
    await kiosk(true, { id: P.id, n: P.n });
    await page.clock.fastForward(3000);
    await go('#/home', 'staff');
    await page.locator('main .homeout button', { hasText: 'Clock out' }).click();
    await page.waitForTimeout(500);
    const box = page.locator('main .stepsask');
    const n0 = await box.locator('.stepsrow').count();
    ok((await box.count()) === 1 && n0 >= 2 && !(await outOf('p14f')), 'F. the closing steps not done are listed (' + n0 + ')');
    const row = box.locator('.stepsrow').filter({ has: page.locator('button', { hasText: /^Done$/ }) }).first();
    const t0 = await row.getAttribute('aria-label');
    await row.locator('button', { hasText: /^Done$/ }).click();
    await page.waitForTimeout(200);
    await page.evaluate(() => SSApp.route()); // a save or sync redraws the screen
    await page.waitForTimeout(400);
    const rows = await box.locator('.stepsrow').evaluateAll(L => L.map(x => x.getAttribute('aria-label')));
    ok((await box.count()) === 1 && rows.length === n0 && /✓ Done/.test(await box.locator('.stepsrow[aria-label="' + t0 + '"]').innerText()), 'F. after a redraw the list is still open, same ' + rows.length + ' rows, ✓ Done kept');
    await box.locator('.stepsrow').nth(1).locator('button', { hasText: 'Leave for the owner' }).click();
    await page.waitForTimeout(200);
    await page.evaluate(() => SSApp.route());
    await page.waitForTimeout(400);
    ok((await box.count()) === 1 && /↷ Left for the owner/.test(await box.locator('.stepsrow').nth(1).innerText()), 'F. Leave for the owner: still open after a redraw');
    await shot('safe-p14-f-steps');
    await box.locator('button', { hasText: 'Not yet' }).click();
    await page.evaluate(() => SSApp.route());
    await page.waitForTimeout(400);
    ok((await page.locator('main .stepsask').count()) === 0 && !(await outOf('p14f')), 'F. Not yet closes it, and it stays closed');
    await page.clock.fastForward(3000); // one clock tap per 2.5 s
    await page.locator('main .homeout button', { hasText: 'Clock out' }).click();
    await page.waitForTimeout(500);
    await page.evaluate(() => SSApp.route());
    await page.waitForTimeout(400);
    await page.locator('main .stepsask button', { hasText: 'Clock out, ' }).click();
    await page.waitForTimeout(600);
    ok(!!(await outOf('p14f')), 'F. Clock out from the list (after a redraw) clocks out');
  });

  // ---------- G. meal break Undo ----------
  await step('G', async () => {
    await clockIn('p14g');
    await kiosk(true, { id: P.id, n: P.n });
    await page.clock.fastForward(3000);
    await go('#/kiosk', 'staff');
    await page.locator('main .kioskbreak button', { hasText: 'Start meal break' }).click();
    await page.waitForTimeout(300);
    const brk = () => page.evaluate(() => (SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === 'p14g').breaks || []).filter(b => !b.undo).length); // fixp15: Undo ends it at its start, marked undo
    const undo = page.locator('#toasttray button', { hasText: 'Undo the break' });
    ok((await brk()) === 1 && (await undo.count()) === 1, 'G. Start meal break: the message has "Undo the break"');
    await undo.click();
    await page.waitForTimeout(300);
    ok((await brk()) === 0 && (await page.locator('main .kioskbreak button', { hasText: 'Start meal break' }).count()) === 1, 'G. Undo takes the break off');
  });

  // ---------- H. the clock-out thanks her ----------
  await step('H', async () => {
    await page.evaluate(
      ([P, k]) => {
        const S = SSApp.state(),
          L = SSShifts.lists().close || [];
        S.shifts.checks[k] = {};
        L.forEach((t, i) => {
          S.shifts.checks[k]['close' + i] = { t, by: P.n, at: new Date().toISOString(), photo: null };
        });
        S.handbook[S.site].awayLog.unshift({ id: 'wp14', at: new Date().toISOString(), by: P.n, sit: 'theft', seen: false, note: 'A hardcover, 2:40 PM, red jacket', ok: null });
        SSApp.save(true);
      },
      [P, key],
    );
    await page.clock.fastForward(3000);
    await go('#/kiosk', 'staff');
    await page.locator('main button.kioskmain', { hasText: 'Clock out' }).click();
    await page.waitForTimeout(600);
    const t = await page.locator('#toasttray').innerText();
    ok(!!(await outOf('p14g')) && /Thanks for handling a hard moment the safe way\./.test(t), 'H. clock-out after a theft note: one kind line (' + flat(t).slice(0, 90) + ')');
    ok(!/Who to text/.test(t), 'H. the store tablet (locked) shows no phone number');
    await kiosk(false);
  });

  // ---------- I. no "earlier day is still open" line for front desk ----------
  await step('I', async () => {
    await page.evaluate(P => {
      const S = SSApp.state(),
        site = S.site;
      localStorage.removeItem('ss-stillseen');
      S.shifts.checks[site + ':2027-01-03'] = {};
      S.shifts.punches[site] = [
        { id: 'p14old', pid: P.id2, who: P.n2, in: new Date('2026-12-30T12:02:00').toISOString(), out: null, brk: 0, via: 'tablet' },
        { id: 'p14me', pid: P.id, who: P.n, in: new Date(Date.now() - 2 * 36e5).toISOString(), out: null, brk: 0, via: 'tablet' },
      ];
      SSApp.save(true);
    }, P);
    await kiosk(true, { id: P.id, n: P.n });
    await go('#/checklists', 'staff');
    await page.locator('main .seg button[data-part="close"]').click();
    await page.waitForTimeout(400);
    const m = await page.locator('main').innerText();
    ok(!/clock-in from an earlier day is still open/.test(m) && (await page.locator('main .stillanon').count()) === 0, 'I. front desk: no "earlier day is still open" line');
    ok((await page.evaluate(() => SSApp.knowAsksAbout(a => a.stillPid === 'p14old').length)) === 1, 'I. the owner is still told once, by itself');
    await kiosk(true, { id: P.idM, n: P.nM });
    await go('#/checklists', 'manager');
    await page.locator('main .seg button[data-part="close"]').click().catch(() => {});
    await page.waitForTimeout(400);
    const om = await page.locator('main .stillon').first().innerText().catch(() => '');
    await kiosk(false);
    ok(/still clocked in from an earlier day; the owner has been told/.test(om), 'I. a manager still sees it (' + flat(om).slice(0, 80) + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
