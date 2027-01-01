// Run: NODE_PATH=/opt/node-tools/node_modules node tests/break-p15-test.js [screenshot folder]
// fixp15-break (p32: a clerk alone on a Sunday; p31: an owner setting up online orders). Demo app on a phone (390 wide),
// store time America/Chicago, clock pinned to Sun Jan 3 2027, 3 PM there:
//   A. Undo the break: the break is ended at its own start (the database never drops a running one), marked undo, and
//      not shown or counted; signed in, "taken off" only once the save is back, and a break the save put back says so
//   B. Start meal break: a short message; the rules fold under "Break rules ›" on the card
//   C. My schedule and pay shows today's breaks (start, end, minutes, unpaid at 30+)
//   D. The theft lesson: "Open it in the app" and "Next" go to the theft note (not Incidents, not the shooting lesson);
//      a manager's next is "After a theft"
//   E. "creepy", "keeps asking for my number", "won't leave": Someone is making me uncomfortable leads in Need a decision?
//      and Ask the app; loose matches say Nothing found + I need the owner + 911
//   F. The refund screen: "They won't take store credit?" opens I need the owner with the ask written
//   G. Store facts: local delivery's "Used by" opens the online orders guide; Ask: who gets told / how many online orders
//   H. How-to guide opens with the beginner steps when the help level is not chosen yet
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


  const card = () => page.locator('main .kioskbreak button');
  const punch = id => page.evaluate(id => SSApp.state().shifts.punches[SSApp.state().site].find(p => p.id === id), id);
  const clockIn = (id, breaks) =>
    page.evaluate(
      ([P, id, breaks]) => {
        const S = SSApp.state();
        S.shifts.punches[S.site] = [{ id, pid: P.id, who: P.n, in: new Date(Date.now() - 3 * 36e5).toISOString(), out: null, brk: 0, via: 'tablet', breaks }];
        SSApp.save(true);
      },
      [P, id, breaks || []],
    );
  const startBreak = async () => {
    await page.clock.fastForward(3000);
    await go('#/kiosk', 'staff');
    await card().filter({ hasText: 'Start meal break' }).click();
    await page.waitForTimeout(300);
  };
  const toasts = () => page.locator('#toasttray').innerText().catch(() => '');

  // ---------- A + B. Undo the break ----------
  await step('A', async () => {
    await clockIn('b15a');
    await kiosk(true, { id: P.id, n: P.n });
    await startBreak();
    const t0 = await toasts();
    ok(/Break started\. Tap End break when you are back\./.test(t0) && !/Wisconsin/.test(t0), 'B. the break message is short (' + flat(t0).slice(0, 80) + ')');
    const rules = page.locator('main details.brkrules');
    ok((await rules.count()) === 1 && /Break rules ›/.test(await rules.locator('summary').innerText()) && !(await rules.evaluate(d => d.open)), 'B. the rules fold under "Break rules ›" on the card');
    await shot('break-p15-b-rules');
    await page.locator('#toasttray button', { hasText: 'Undo the break' }).click();
    await page.waitForTimeout(300);
    let p = await punch('b15a');
    ok(p.breaks.length === 1 && p.breaks[0].undo === true && p.breaks[0].e === p.breaks[0].s, 'A. Undo ends the break at its own start, marked undo (the database keeps that)');
    ok((await card().filter({ hasText: 'Start meal break' }).count()) === 1 && /Break taken off/.test(await toasts()), 'A. the card is back to Clocked in, "Break taken off"');
    ok((await page.locator('main details.brkrules').count()) === 0, 'B. no rules fold when not on break');
    // signed in: the save says what happened
    await page.evaluate(() => {
      window.__flush = SSApp.sync && SSApp.sync.flush;
      SSApp.sync = SSApp.sync || {};
      SSApp.clockLive = true;
    });
    for (const [mode, want] of [
      ['ok', /Break taken off\. Saved\./],
      ['back', /could NOT be taken off\. Tap End break now/],
      ['offline', /taken off on this device\. It sends by itself/],
    ]) {
      await clockIn('b15' + mode);
      await startBreak();
      await page.evaluate(m => {
        SSApp.sync.flush = async () => {
          await new Promise(r => setTimeout(r, 200));
          if (m === 'back') {
            const p = SSApp.state().shifts.punches[SSApp.state().site][0];
            p.breaks = p.breaks.map(b => (b.undo ? { s: b.s, e: null } : b)); // the server put the running break back
          }
          return m === 'offline' ? 1 : 0;
        };
      }, mode);
      await page.locator('#toasttray button', { hasText: 'Undo the break' }).click();
      await page.waitForTimeout(50);
      const mid = await toasts();
      await page.waitForTimeout(500);
      const t = await toasts();
      ok(/saving/.test(mid) && !/Break taken off/.test(mid) && want.test(t), 'A. signed in (' + mode + '): "saving…" first, then ' + flat(t).slice(0, 70));
      if (mode === 'back') ok((await card().filter({ hasText: 'End break' }).count()) === 1, 'A. a break the save put back shows On break again');
    }
    await page.evaluate(() => {
      SSApp.sync.flush = window.__flush;
      delete SSApp.clockLive;
    });
  });

  // ---------- C. breaks in My schedule and pay ----------
  await step('C', async () => {
    await clockIn('b15c');
    await page.evaluate(() => {
      const at = m => new Date(Date.now() - m * 6e4).toISOString();
      SSApp.state().shifts.punches[SSApp.state().site][0].breaks = [{ s: at(150), e: at(115) }, { s: at(100), e: at(90) }, { s: at(60), e: at(60), undo: true }];
      SSApp.save(true);
    });
    await go('#/myhours', 'staff');
    const t = await page.locator('main .mytoday').first().innerText().catch(() => '');
    ok(/break [^,]+ to [^,]+ \(35 min, unpaid\)/.test(t) && /\(10 min, paid\)/.test(t) && (t.match(/break /g) || []).length === 2, 'C. My hours lists the breaks, unpaid at 30+, no undone one (' + flat(t).slice(0, 110) + ')');
    await shot('break-p15-c-myhours');
    await kiosk(false);
    await go('#/home'); // the tablet's tap-in ends first
    await go('#/timesheets', 'owner');
    const ts = flat(await page.locator('main').textContent());
    ok(/35 min unpaid break · break taken off \(started /.test(ts), 'C. Timesheets tell the manager a break was taken off (' + (ts.match(/.{30}(unpaid|paid) break.{60}/) || [ts.slice(0, 300)])[0] + ')');
    await kiosk(false);
  });

  // ---------- D. the theft lesson ----------
  await step('D', async () => {
    await go('#/lesson/caught', 'staff');
    ok((await page.locator('main a.bas-go[href="#/incidents"]').count()) === 0 && (await page.locator('main a.bas-go[href="#/away/theft"]').count()) === 1, 'D. "Open it in the app" opens the theft note');
    const nx = await page.locator('main a.bas-next').innerText();
    ok(/Write down what you saw/.test(nx) && !/shooting/.test(nx) && (await page.locator('main a.bas-next[href="#/away/theft"]').count()) === 1, 'D. staff: next is "Write down what you saw" (' + flat(nx) + ')');
    await go('#/lesson/caught', 'manager');
    ok(/After a theft/.test(await page.locator('main a.bas-next').innerText()), 'D. manager: next is "After a theft"');
  });

  // ---------- E. someone making me uncomfortable ----------
  const CREEP = ['guy keeps asking for my number', 'creepy man following me around', 'a guy keeps asking for my number and wont leave', "he won't leave me alone", 'this man is harassing me'];
  await step('E', async () => {
    for (const q of CREEP) ok((await page.evaluate(q => SSApp.safeTopic(q), q)) === 'creep', 'E. "' + q + '" is the uncomfortable topic');
    for (const q of ["I'm scared", 'my coworker keeps asking for my number', 'customer wants a bag', 'follow the steps']) ok((await page.evaluate(q => SSApp.safeTopic(q), q)) !== 'creep', 'E. "' + q + '" is not');
    for (const q of CREEP.slice(0, 3)) {
      const r = await ask('staff', q);
      ok(/^🛑 Someone is making me uncomfortable\n/.test(r.t) && /911/.test(r.t) && r.acts.some(a => a[1] === '#/away/uncomfortable') && r.acts.some(a => a[1] === '#/needowner') && !/Charge a phone/.test(r.t), 'E. Ask: "' + q + '" gets the uncomfortable steps (' + flat(r.t).slice(0, 50) + ')');
    }
    await go('#/away', 'staff');
    const find = page.locator('main input[type=search]');
    const vis = () => page.evaluate(() => [...document.querySelectorAll('main .sit-grid button')].filter(x => !x.hidden).map(x => x.dataset.sit));
    for (const q of CREEP.slice(0, 2)) {
      await find.fill(q);
      await page.waitForTimeout(150);
      const v = await vis();
      ok(v[0] === 'uncomfortable' && v.length <= 2 && (await page.locator('main .safelead:not([hidden]) a[href="#/away/uncomfortable"]').count()) === 1, 'E. Need a decision? "' + q + '": uncomfortable leads (' + v.join(',') + ')');
    }
    await page.waitForTimeout(1200);
    await shot('break-p15-e-creep');
    ok((await page.evaluate(() => [...document.querySelectorAll('main .sit-grid button')].filter(x => x.offsetParent).length)) <= 2, 'E. only those show on screen (hidden topics are not drawn)');
    await find.fill('the lamp in the window flickers');
    await page.waitForTimeout(150);
    const none = await page.locator('main p.msg[role=status]:not([hidden])').first().innerText().catch(() => '');
    ok(/^Nothing found\./.test(none) && /If you feel unsafe, call 911\./.test(none) && (await page.locator('main p.msg[role=status]:not([hidden]) a[href="#/needowner"]').count()) === 1, 'E. a loose match says Nothing found, I need the owner, 911 (' + flat(none).slice(0, 60) + ')');
    await find.fill('zzqx');
    await page.waitForTimeout(150);
    ok(/If you feel unsafe, call 911\./.test(await page.locator('main p.msg[role=status]:not([hidden])').first().innerText()), 'E. no match at all says 911 too');
  });

  // ---------- F. they won't take store credit ----------
  await step('F', async () => {
    await go('#/away/refund', 'staff');
    const pickA = async (lbl, t) => page.locator('main .seg[aria-label="' + lbl + '"] button', { hasText: t }).first().click();
    await pickA('Did they buy it here?', 'Yes');
    await pickA('How is it?', 'Like new');
    await pickA('When did they buy it?', 'In the last');
    await pickA('Proof they bought it here?', 'No receipt');
    await page.waitForTimeout(200);
    const p = page.locator('main p.nocredit');
    ok((await p.count()) === 1 && !(await p.evaluate(x => !!x.closest('details'))), 'F. "They won\'t take store credit?" shows outside the fold');
    await p.locator('button', { hasText: 'I need the owner' }).click();
    await page.waitForTimeout(500);
    const draft = await page.evaluate(() => {
      const box = document.querySelector('main textarea');
      return (box && box.value) || '';
    });
    ok(/#\/needowner/.test(await page.evaluate(() => location.hash)) && /won't take store credit for a return \(no receipt\)/.test(draft), 'F. I need the owner opens with the ask written (' + flat(draft).slice(0, 60) + ')');
  });

  // ---------- G. facts link, online orders asks ----------
  await step('G', async () => {
    await page.evaluate(() => {
      SSApp.state().tier = 'owner';
      SSApp.facts.set('delivery.area', 'Within 5 miles of the store');
    });
    await go('#/facts', 'owner');
    const rows = page.locator('main .factrow', { hasText: 'Local delivery' });
    const meta = await rows.first().locator('.factmeta').first().innerText().catch(() => '');
    ok((await rows.first().locator('a[href="#/guide/online"]').count()) >= 1 && (await rows.locator('a[href="#/guide"]').count()) === 0 && !/How-to guides/.test(meta), 'G. Local delivery "Used by" opens the online orders guide (' + flat(meta).slice(0, 70) + ')');
    const who = await ask('owner', 'when a pickup order comes in online, who on my staff gets told?');
    ok(/^Shopify emails the people on its staff list for new orders \(in Shopify: Settings › Notifications › Staff notifications/.test(who.t) && /This app doesn't alert anyone/.test(who.t), 'G. "who gets told": one sentence (' + flat(who.t).slice(0, 60) + ')');
    const n = await ask('owner', 'how many online and pickup orders did we get this week and what did they earn?');
    ok(/^Shopify isn't connected, so no online orders are counted yet\./.test(n.t), 'G. "how many online orders": not connected, none counted (' + flat(n.t).slice(0, 60) + ')');
  });

  // ---------- H. guide level not chosen ----------
  await step('H', async () => {
    await page.evaluate(() => {
      const S = SSApp.state();
      if (S.ramp) S.ramp.modes = {};
      localStorage.removeItem('shop-steady-mode');
      localStorage.removeItem('shop-steady-helpwho');
      SSApp.save(true);
    });
    await go('#/guide/online', 'owner');
    const chosen = await page.evaluate(() => SSApp.helpChosen && SSApp.helpChosen());
    const on = await page.locator('main .gsegs .gseg.on').innerText().catch(() => '');
    ok(!chosen && /New to this/.test(on), 'H. not chosen yet: the guide opens on "New to this" (' + on + ', chosen ' + chosen + ')');
  });

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  done();
})();
