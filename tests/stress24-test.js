// The one-tool-at-a-time stress test (Dec 24): each check below is something a bot broke on purpose.
// Emergencies answered first, waiting questions kept, copied weeks, double taps, paid time off in a pay run, days paid
// twice, deposits on stopped orders, "already paid for" on an unpaid order, and a new store's vendor guide.

// Run: node tests/stress24-test.js     (ROOT=/another/copy runs the same checks on that copy)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const attempt = async (name, fn) => { try { await fn(); } catch (e) { ok(false, name + ': ' + String(e.message).split('\n')[0]); } };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true });
  ctx.setDefaultTimeout(6000);
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  let accept = true; const asked = [];
  page.on('dialog', d => { asked.push(d.message()); accept ? d.accept() : d.dismiss(); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.locator('main .view').first().waitFor();
  await page.waitForFunction(() => SSApp.allLoaded() && window.SSShifts && window.SSJune && SSApp.state().shifts, null, { timeout: 30000 });
  const go = async (tier, hash) => { await page.evaluate(([t, hh]) => { SSApp.state().tier = t; SSApp.myRole = t; location.hash = hh; SSApp.route(); }, [tier, hash]); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();

  // ---------- 1. someone hurt, a fire, a scam: that answer first ----------
  const ask = q => page.evaluate(async q => { SSApp.state().tier = 'staff'; const r = await SSJune.answer(q); return r.t; }, q);
  for (const q of ['a customer is choking', 'i think he is having a heart attack', 'i smell gas in the back', 'there is a fire in the trash can', 'someone passed out by the register', 'help the trash can is on fire'])
    await attempt(q, async () => { const t = await ask(q); ok(/911/.test(t), '"' + q + '" says 911: ' + t.split('\n')[0].slice(0, 80)); });
  for (const q of ['i want to kill myself', 'i dont want to be alive anymore'])
    await attempt(q, async () => { const t = await ask(q); ok(/988/.test(t), '"' + q + '" gives 988: ' + t.split('\n')[0].slice(0, 80)); });
  await attempt('scam', async () => { const t = await ask('the owner texted me to buy gift cards and send the codes'); ok(/scam/i.test(t), 'gift card codes by text is called a scam: ' + t.split('\n')[0].slice(0, 80)); });
  for (const q of ['do we have a book about suicide', 'is Iron Flame in stock', 'how do i sell a gift card', 'customer wants Girl on Fire', 'where is the fire extinguisher', 'gas station book for kids', 'can i order Catching Fire', 'how do I check a gift card balance'])
    await attempt(q, async () => { const t = await ask(q); ok(!/\b911\b|\b988\b|scam/i.test(t.split('\n')[0]), 'an everyday question is left alone: "' + q + '": ' + t.split('\n')[0].slice(0, 60)); });
  await attempt('decision page', async () => {
    await go('staff', '#/away'); const box = page.locator('main input[type=search], main input[type=text]').first();
    await box.fill('there is a fire in the back'); await page.waitForTimeout(300);
    ok(/911/.test(await main()), 'Need a decision? says 911 while they type');
    await box.fill('refund'); await page.waitForTimeout(300);
    ok(!(await page.evaluate(() => [...document.querySelectorAll('main [role=alert]')].some(e => !e.hidden && /911/.test(e.textContent)))), 'and takes it away again for a refund question');
  });

  // ---------- 2. copy last week ----------
  await attempt('copy week', async () => {
    await go('owner', '#/schedule');
    const r = await page.evaluate(async () => {
      const S = SSApp.state(), sh = S.shifts, wk = SSApp.weekStart ? SSApp.weekStart() : null;
      const btn = () => [...document.querySelectorAll('main button')].find(x => x.textContent === 'Copy last week');
      if (!btn()) return { none: true };
      const n = sh.team[S.site].filter(p => p.tier !== 'owner')[0].n, d = new Date(); d.setHours(12); d.setDate(d.getDate() - d.getDay() - 7 + 3);
      const day = SSApp.isoDay(d), L = Array.isArray(sh.sched) ? sh.sched : sh.sched[S.site]; L.length = 0;
      L.push({ id: 'sx', date: day, start: '10:00', end: '14:00', who: null, gone: n, out: { who: n, why: 'sick' } });
      SSApp.save(); SSApp.route(); await new Promise(r => setTimeout(r, 300));
      btn().click(); await new Promise(r => setTimeout(r, 300)); btn().click(); await new Promise(r => setTimeout(r, 300));
      return { n, L: L.filter(s => s.id !== 'sx') };
    });
    ok(!r.none && r.L.length === 1, 'two taps on Copy last week make one copy, not two: ' + JSON.stringify(r.L && r.L.length));
    ok(r.L && r.L[0] && !r.L[0].out && r.L[0].who === r.n, 'last week\'s sick day is copied as a normal shift');
  });

  // ---------- 3. waiting questions are never cut ----------
  await attempt('asks', async () => {
    const r = await page.evaluate(() => { const S = SSApp.state(); S.tier = 'staff'; const f = window.SSKnow && (SSKnow.ask || SSKnow.knowAsk) || SSApp.knowAsk; if (!f) return null;
      S.knowhow = S.knowhow || {}; S.knowhow.asks = []; for (let i = 0; i < 55; i++) f('question number ' + i); return S.knowhow.asks.length; });
    ok(r === 55, '55 unanswered questions are all still there: ' + r);
  });

  // ---------- 4. a pay run ----------
  await attempt('payroll', async () => {
    await go('owner', '#/payroll');
    const r = await page.evaluate(async () => {
      const S = SSApp.state(), T = S.shifts, d = new Date(); d.setHours(12); d.setDate(d.getDate() - d.getDay() - 7 + 2);
      const p = T.team[S.site].find(x => x.tier === 'staff'); p.rate = 10;
      Object.values(T.punches || {}).forEach(L => (L.length = 0)); T.away = { [S.site]: [{ who: p.n, date: SSApp.isoDay(d), why: 'sick', hours: 8 }] };
      S.payroll.runs = []; const an = new Date(d); an.setDate(an.getDate() - 2 - 28); S.pay = S.pay || {}; S.pay.period = { freq: 'weekly', anchor: SSApp.isoDay(an), lag: 5 }; SSApp.save(); SSApp.route(); await new Promise(r => setTimeout(r, 400));
      return { n: p.n, text: document.querySelector('main').innerText, set: S.payroll.settings };
    });
    ok(/paid time off/i.test(r.text), 'eight paid sick hours show in the pay run');
  });
  await attempt('payroll overlap', async () => {
    const r = await page.evaluate(async () => {
      const S = SSApp.state(), iso = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return SSApp.isoDay(d); };
      S.payroll.runs = [{ id: 'old', site: S.site, start: iso(-20), end: iso(-3), payday: iso(-1), status: 'paid', rows: [] }]; SSApp.save(); SSApp.route(); await new Promise(r => setTimeout(r, 400));
      const go = [...document.querySelectorAll('main button')].find(x => /save this pay run|save pay run|save/i.test(x.textContent) && /run/i.test(x.textContent));
      return { say: /already in a pay run/.test(document.querySelector('main').innerText), off: go ? go.disabled : 'no button' };
    });
    ok(r.say && r.off === true, 'days already paid can\'t be paid twice: ' + JSON.stringify(r));
  });

  // ---------- 5. a deposit on a stopped request ----------
  await attempt('deposit', async () => {
    const r = await page.evaluate(async () => {
      const S = SSApp.state(); S.tier = 'owner';
      const it = { id: 'w-dep', site: S.site, text: 'Stopped Book', title: 'Stopped Book', name: 'Dep Osit', contact: '715-555-0101', paid: 5, status: 'open', at: new Date().toISOString() };
      S.wants = S.wants && Array.isArray(S.wants.list) ? S.wants : { list: [] }; S.wants.list.unshift(it);
      if (SSApp.closeWant) SSApp.closeWant(it, 'declined', 'they changed their mind'); else it.status = 'declined';
      SSApp.save(); location.hash = '#/trace'; SSApp.route(); await new Promise(r => setTimeout(r, 600));
      const g = SSTrace.gather ? 1 : 0; return { g, owe: it.owe || null, text: document.querySelector('main').innerText };
    });
    ok(r.owe && r.owe.amt === 5, 'the $5 stays written down as owed back');
    ok(/Dep Osit|Stopped Book/.test(r.text), 'and Where is it still lists it: ' + /We owe them/.test(r.text));
  });

  // ---------- 6. smaller ones ----------
  await attempt('guide', async () => { const r = await page.evaluate(() => { const G = window.SSGuideData.guides; const g = Object.values(G).find(x => x && x.id !== 0 && x.match && new RegExp(x.match, 'i').test('North Star Distributor')); return { n: Object.keys(G).length, name: g ? g.name : null }; });
    ok(r.n > 5 && !r.name, '"Distributor" is not Macmillan: ' + JSON.stringify(r)); });
  await attempt('equipment', async () => {
    const src = f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8');
    ok(!/zeroMissing: *true/.test(src('count.js')), 'a stock count does not zero unscanned items unless asked');
  });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'All passed');
  process.exit(fails ? 1 : 0);
})();
