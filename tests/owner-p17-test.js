// Run: node tests/owner-p17-test.js [screenshot folder]
// Pass 17 (bots p37 owner with a one-star review, p36 spring buying, p35 school book fair). Demo app, clock pinned to
// Sat Jan 2 2027, 6 PM (CI is UTC). Made-up names and numbers.
//   A. Make something right: the owner gives it directly ("Given by owner"); a clerk over the limit still asks
//   B. a long customer note with a $ saves; a typed note survives a reload; a refused note keeps its words; header text
//   C. Reviews (#/reviews): Google listing link or box, the calm reply with the store name, "Replied" log; staff: tell the owner
//   D. Ask: one-star / bad review / Yelp -> Reviews + lesson (owner), tell the owner (staff); "message all my staff";
//      lesson links say the lesson's title; "bad review" never offers the bad-day building lesson
//   E. Tell the whole team: on each person's Today until Got it, with who has seen it
//   F. spring budget: the running order list counts against one budget, and the card says which
//   G. books out and back: ISBN and title are one book (or it asks); Sold waits for the first book back
//   H. the event date moves: "Move their shifts too?"; one shift offer per person; the fair's cash and card
//   I. the first safe count is a "Starting count"
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..'),
  OUT = process.argv[2] || '';
let fails = 0;
const ok = (c, m) => {
  console.log((c ? 'PASS ' : 'FAIL ') + m);
  if (!c) fails++;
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
  let dlgYes = true,
    dlgLast = '';
  page.on('dialog', d => {
    dlgLast = d.message();
    return dlgYes ? d.accept() : d.dismiss();
  });
  await page.clock.install({ time: new Date('2027-01-02T18:00:00') });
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
  const txt = async () => flat(await page.locator('main').innerText());
  const boot = async () => {
    await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'), null, { timeout: 60000 });
    await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && window.SSJune && SSApp.handoffCard && SSApp.reviewsLine && window.SSBuyBudget, null, { timeout: 30000 });
  };
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await boot();
  const set = (fn, a) => page.evaluate(fn, a);

  // ---------- A. Make something right: the owner gives it directly ----------
  await step('A', async () => {
    await set(() => { const a = SSApp.state().handbook[SSApp.state().site].away; a.lim = Object.assign({}, a.lim, { comp: 15 }); SSApp.save(true); });
    await go('#/away/comp', 'owner');
    let t = await txt();
    ok(/You're the owner: you decide any amount/.test(t) && /Staff may give up to \$15\.00/.test(t), 'A. the owner is told they decide, and the staff limit');
    await page.locator('main .away input[type=number]').fill('25');
    await page.locator('main .away input[maxlength="200"]').fill('Late special order, sorry');
    await page.locator('main .away .chkbtn').click();
    await page.waitForTimeout(600);
    const res = flat(await page.locator('main .awayres').innerText());
    ok(/Given by owner\./.test(res) && /Written down at/.test(res) && !/ask the owner|Send to the owner|not given/i.test(res), 'A. $25 over $15: "Given by owner", written down, no ask-the-owner loop (' + res.slice(0, 160) + ')');
    ok(/Store credit or money back is given on the register/.test(res), 'A. it says where store credit is given');
    const e = await set(() => SSApp.state().handbook[SSApp.state().site].awayLog.find(x => x.sit === 'comp'));
    ok(e && e.ok === true && e.byOwner === true && e.amt === 25, 'A. logged as given, by the owner (' + JSON.stringify(e && { ok: e.ok, byOwner: e.byOwner, amt: e.amt }) + ')');
    const lines = await set(() => SSApp.awayDecided('2000-01-01'));
    ok(lines.some(l => /Made it right: \$25\.00 \(given by owner\)/.test(l)), 'A. the decided list says "given by owner"');
    await shot('owner-p17-a-owner');
    // a clerk over the limit still asks
    await go('#/away/comp', 'staff');
    await page.locator('main .away input[type=number]').fill('24');
    await page.locator('main .away .chkbtn').click();
    await page.waitForTimeout(600);
    t = flat(await page.locator('main .awayres').innerText());
    ok(/over the \$15\.00 limit: not given/.test(t) && !/Given by owner/.test(t), 'A. a clerk over the limit is still told to ask (' + t.slice(0, 90) + ')');
  });

  // ---------- B. a long customer note saves; an unsaved one survives a reload ----------
  let cid = '';
  await step('B', async () => {
    cid = await set(() => { const P = SSApp.peopleData ? SSApp.peopleData() : SSApp.state().people; const S = SSApp.state(); P.customers[S.site] = P.customers[S.site] || []; const c = { id: 'p17cust', n: 'Robin Vale', email: '', phone: '', bday: '', likes: '', consent: false, notes: '', orders: [], since: '2027-01-01' }; P.customers[S.site].push(c); SSApp.save(true); return c.id; });
    await go('#/regular/' + cid, 'owner');
    let t = await txt();
    ok(/Nothing to remember yet/.test(t), 'B. a new card says nothing to remember yet');
    const long = 'Jan 1: special order arrived ~2 weeks late, nobody called her with the delay. Left 1-star review + angry email. Owner called to apologize; refunded the book in full at the register and gave $25 store credit (register). Call back if anything else.';
    await page.locator('main textarea[aria-label^="Add a note"]').fill(long);
    await page.locator('main button', { hasText: '+ Note' }).click();
    await page.waitForTimeout(600);
    const n = await set(id => { const S = SSApp.state(); return (((((S.custmem || {})[S.site] || {}).cards || {})[id] || {}).notes || []).map(x => x.t); }, cid);
    ok(n.length === 1 && n[0] === long, 'B. the ~230-character note with a $ is saved (' + n.length + ')');
    t = await txt();
    ok(/1 note below\./.test(t) && !/Nothing to remember yet/.test(t), 'B. the card header counts the note, not "nothing to remember"');
    // typed, not saved, then a reload
    await page.locator('main textarea[aria-label^="Add a note"]').fill('Wants the sequel when it comes');
    await page.waitForTimeout(300);
    await page.evaluate(() => SSApp.save(true));
    await page.reload();
    await boot();
    await go('#/regular/' + cid, 'owner');
    const v = await page.locator('main textarea[aria-label^="Add a note"]').inputValue();
    ok(v === 'Wants the sequel when it comes' && /Not saved yet: tap \+ Note/.test(await txt()), 'B. a typed note comes back after a reload, marked not saved (' + v + ')');
    // a refused note keeps its words and says why
    await page.locator('main textarea[aria-label^="Add a note"]').fill('She was in the hospital last week');
    await page.locator('main button', { hasText: '+ Note' }).click();
    await page.waitForTimeout(400);
    ok((await page.locator('main textarea[aria-label^="Add a note"]').inputValue()) === 'She was in the hospital last week' && /Not saved\. That looks like health/.test(await txt()), 'B. a refused note keeps the words and says why');
    await shot('owner-p17-b-note');
    await page.locator('main textarea[aria-label^="Add a note"]').fill('');
    await page.locator('main textarea[aria-label^="Add a note"]').dispatchEvent('input');
  });

  // ---------- C. Reviews ----------
  await step('C', async () => {
    await go('#/reviews', 'owner');
    let t = await txt();
    const store = await set(() => SSApp.site().name);
    const rep = await page.locator('main .revreply textarea').inputValue();
    ok(rep.includes(store) && /\[what went wrong\]/.test(rep), 'C. the calm reply is filled with the store name (' + rep.slice(0, 80) + ')');
    ok(/Paste your Google listing address/.test(t), 'C. no Google address yet: a box to paste it');
    await page.locator('main .revlisting input').fill('https://g.page/lantern-row-books');
    await page.locator('main .revlisting button', { hasText: 'Save' }).click();
    await page.waitForTimeout(500);
    ok((await page.locator('main .revlisting a[href="https://g.page/lantern-row-books"]').count()) === 1, 'C. saved: "Open your Google reviews" goes there');
    const hubLink = await set(() => SSApp.socialHub.hub().links.google);
    ok(hubLink === 'https://g.page/lantern-row-books', 'C. the same address as on Social media');
    await page.locator('main .revlog input[aria-label="Short note"]').fill('1 star, late order. Thanked her, asked her to call.');
    await page.locator('main .revlog button', { hasText: 'Mark replied' }).click();
    await page.waitForTimeout(500);
    const log = await set(() => { const S = SSApp.state(); return ((S.custmem || {})[S.site] || {}).reviews || []; });
    ok(log.length === 1 && log[0].where === 'Google' && log[0].day === '2027-01-02' && /late order/.test(log[0].note), 'C. "Replied" is logged in the private customer area (' + JSON.stringify(log[0] || {}).slice(0, 120) + ')');
    t = await txt();
    ok(/Jan 2, 2027 · Google: 1 star, late order/.test(t), 'C. the log lists it');
    await shot('owner-p17-c-reviews');
    const V = await set(() => ({ why: !!SSWhy.screens.reviews, help: !!SSRamp.helpLines().reviews, learn: (SSBasicsData.learnAt.reviews || []).includes('reviews') }));
    ok(V.why && V.help && V.learn, 'C. the screen has its why, its "?" and its lesson (' + JSON.stringify(V) + ')');
    await go('#/reviews', 'staff');
    t = await txt();
    ok(!(await page.locator('main .revreply').count()) && !/A calm reply to start from/.test(t), 'C. staff get no reply box or log');
  });

  // ---------- D. Ask the app ----------
  await step('D', async () => {
    const ask = (q, tier) => page.evaluate(([q, tier]) => { SSApp.state().tier = tier; SSApp.save(true); return SSJune.answer(q).then(r => ({ t: r.t, acts: (r.acts || []).map(a => [a[0], typeof a[1] === 'string' ? a[1] : a[1].href]) })); }, [q, tier]);
    for (const q of ['how do I answer a one-star review', 'someone left a bad review', 'a 1 star google review', 'yelp']) {
      const r = await ask(q, 'owner');
      ok(r.acts.some(a => a[1] === '#/reviews') && r.acts.some(a => a[1] === '#/lesson/reviews'), 'D. owner "' + q + '": Reviews card + the lesson (' + flat(r.t).slice(0, 50) + ')');
    }
    let r = await ask('how do I answer a one-star review', 'staff');
    ok(!r.acts.some(a => a[1] === '#/reviews') && /owner or a manager/.test(r.t), 'D. staff: tell the owner, no Reviews card');
    r = await ask('send a message to all my staff', 'owner');
    ok(r.acts.some(a => a[1] === '#/handoff/team'), 'D. "send a message to all my staff": Tell the whole team (' + flat(r.t).slice(0, 50) + ')');
    const hits = await page.evaluate(() => { SSApp.state().tier = 'owner'; return SSApp.helpSearch('bad review').map(x => [x.href, x.label]); });
    ok(!hits.some(h => /emergplan|shooter/.test(h[0])), 'D. "bad review" never offers the bad-day building lesson (' + hits.map(h => h[0]).join(' ') + ')');
    const les = hits.find(h => h[0] === '#/lesson/reviews');
    ok(les && /^Lesson: Reviews and your Google listing \(3 min\)$/.test(les[1]), 'D. the lesson link says its title (' + (les && les[1]) + ')');
  });

  // ---------- E. Tell the whole team ----------
  await step('E', async () => {
    await go('#/handoff/team', 'owner');
    const ownerName = await set(() => SSApp.me());
    await page.locator('main .teamtell textarea').fill('When a special order is late, we call or text the customer the same day.');
    await page.locator('main .teamtell button', { hasText: 'Tell the whole team' }).click();
    await page.waitForTimeout(600);
    let t = flat(await page.locator('main .teamtell').innerText());
    ok(/Not seen yet:/.test(t), 'E. the owner sees who has not seen it (' + t.slice(-120) + ')');
    const names = await set(() => SSShifts.teamNames());
    await set(() => { SSApp.state().tier = 'staff'; SSApp.save(true); });
    const me1 = await set(() => SSApp.me());
    await go('#/home', 'staff');
    const card = page.locator('main .handrule', { hasText: 'To the whole team' });
    ok((await card.count()) === 1 && /call or text the customer the same day/.test(flat(await card.innerText())), 'E. staff Today shows the team note (' + me1 + ')');
    await shot('owner-p17-e-staff');
    await card.locator('button', { hasText: 'Got it' }).click();
    await page.waitForTimeout(500);
    ok((await page.locator('main .handrule', { hasText: 'To the whole team' }).count()) === 0, 'E. Got it takes it off this person\'s Today');
    const n = await set(() => SSApp.state().handoff.find(x => x.team));
    ok(n && n.seen && Object.keys(n.seen).some(k => k === me1), 'E. the seen list has this person');
    await go('#/handoff/team', 'owner');
    t = flat(await page.locator('main .teamtell').innerText());
    ok(/Seen by/.test(t) || /Not seen yet/.test(t), 'E. the owner\'s list says who has and hasn\'t seen it (' + t.slice(-160) + ', team ' + names.join('/') + ')');
    await go('#/home', 'owner');
    ok((await page.locator('main .teammine').count()) === 1, 'E. the owner\'s Today shows the note\'s seen line');
    ok(!!ownerName, 'E. written by the owner (' + ownerName + ')');
  });

  // ---------- F. spring budget: one bucket ----------
  await step('F', async () => {
    await set(() => { const S = SSApp.state(); S.listorders = S.listorders || {}; const m = (S.listorders[S.site] = S.listorders[S.site] || { lists: [], set: { target: 0.5, channels: {} } }); m.queue = m.queue || []; m.queue.push({ id: 'p17q', at: '2027-01-02', isbn: '9780000000002', title: 'Spring test book', qty: 2, ch: 'prh', cost: 10, src: 'Sheet' }); S.cashflow = S.cashflow || {}; delete (S.cashflow[S.site] || {}).spring; SSApp.save(true); });
    await go('#/buybudget', 'owner');
    await page.waitForTimeout(800);
    const bar = () => page.locator('main .bbbar').getAttribute('aria-label');
    let b = await bar();
    ok(/already listed \$20/.test(b), 'F. no spring budget: the order list counts in this month\'s money (' + b + ')');
    ok(/counted in this month's new-book money above until you save a spring budget/.test(await txt()), 'F. and the spring card says so');
    await set(() => { const S = SSApp.state(); S.cashflow[S.site] = S.cashflow[S.site] || {}; S.cashflow[S.site].spring = { amt: 12000, at: '2027-01-02', by: 'Owner' }; SSApp.save(true); });
    await go('#/buybudget', 'owner');
    await page.waitForTimeout(800);
    b = await bar();
    ok(/already listed \$0/.test(b), 'F. spring budget saved: the list counts only against it (' + b + ')');
    const t = await txt();
    ok(/The running order list counts against this budget, not against this month's money above/.test(t) && /\$20 of \$12,000/.test(t), 'F. the spring card says which budget');
    ok(/lowest-margin rule|store's \d+% margin \(stock costs \d+% of sales\)/.test(t), 'F. the break-even line names which margin it uses');
    await shot('owner-p17-f-spring');
  });

  // ---------- G. books out and back, the event date, the first safe count ----------
  await step('G', async () => {
    const id = await set(() => { const S = SSApp.state(); S.events = S.events || []; const x = { id: 'p17ev', site: S.site, plan: true, kind: 'offsite', title: 'School fair test', date: '2027-01-09', start: '09:00', end: '15:00', where: 'Lincoln School', crew: [], run: '', people: 0, partners: [], signups: [], stock: [] }; S.events.push(x); SSApp.save(true); return x.id; });
    await go('#/events/' + id, 'manager');
    const add = async (dir, what, n) => {
      await page.locator('main input[name=evdir][value=' + dir + ']').check();
      await page.locator('main input[name=evbook]').fill(what);
      await page.locator('main input[name=evqty]').fill(String(n));
      await page.locator('main .evstockadd').click();
      await page.waitForTimeout(400);
    };
    await add('out', '9780439708180', 30);
    let t = flat(await page.locator('main .evstock').innerText());
    ok(/Sold shows once the first book is back/.test(t) && /30 0 —/.test(t.replace(/\s+/g, ' ')), 'G. before anything comes back, Sold is "—" (' + t.slice(0, 200) + ')');
    await add('back', "Harry Potter and the Sorcerer's Stone", 5);
    t = flat(await page.locator('main .evstock').innerText());
    ok(/Which book is "Harry Potter/.test(t), 'G. a title coming back while an ISBN has no title asks which book');
    await page.locator('main .evstockask button', { hasText: '9780439708180' }).click();
    await page.waitForTimeout(400);
    const st = await set(() => SSApp.state().events.find(x => x.id === 'p17ev').stock);
    ok(st.length === 1 && st[0].out === 30 && st[0].back === 5 && /Harry Potter/.test(st[0].t), 'G. one row: 30 out, 5 back, the title on it (' + JSON.stringify(st) + ')');
    await add('back', "harry potter and the sorcerer's stone", 2);
    const st2 = await set(() => SSApp.state().events.find(x => x.id === 'p17ev').stock);
    ok(st2.length === 1 && st2[0].back === 7, 'G. the title again goes on the ISBN row (' + st2.map(r => r.back) + ')');
    t = flat(await page.locator('main .evstock').innerText());
    ok(/All 30 7 23/.test(t.replace(/\s+/g, ' ')), 'G. sold shows once books are back (out 30, back 7, sold 23)');
    await shot('owner-p17-g-books');
  });

  await step('H', async () => {
    // the date moves: their shifts are offered to move too; one shift offer per person
    const r = await set(() => {
      const S = SSApp.state(), x = S.events.find(y => y.id === 'p17ev'), P = SSShifts.plan, p = P.active().find(q => q.tier !== 'owner');
      x.crew = [p.n]; x.run = p.n;
      const had = P.sched().find(s => s.date === '2027-01-09' && s.who === p.n), a = had ? {} : SSShifts.addOne({ date: '2027-01-09', start: '08:30', end: '15:00', who: p.n, at: 'School fair test' });
      if (had) had.at = 'School fair test';
      SSApp.save(true); return { who: p.n, err: a.err || '' };
    });
    await go('#/events/p17ev', 'manager');
    let n = await page.locator('main button', { hasText: /^Give .* a shift/ }).count();
    ok(n === 0, 'H. the person already has a shift: no "Give a shift" offer (' + n + ', ' + r.err + ')');
    const sum = page.locator('main details summary', { hasText: /Change the (plan|details)/ }).first();
    await sum.click();
    await page.locator('main input[name=date]').first().fill('2027-01-16');
    await page.locator('main details form button[type=submit]').first().click();
    await page.waitForTimeout(700);
    let t = flat(await page.locator('main').innerText());
    ok(/Move their shifts too\?/.test(t), 'H. changing the date asks "Move their shifts too?"');
    await page.locator('main .evmoveyes').click();
    await page.waitForTimeout(500);
    const sh = await set(w => SSShifts.plan.sched().filter(s => s.at === 'School fair test').map(s => s.date), r.who);
    ok(sh.length === 1 && sh[0] === '2027-01-16', 'H. the shift moved with the fair (' + sh + ')');
    await set(w => { const S = SSApp.state(), x = S.events.find(y => y.id === 'p17ev'); SSShifts.plan.sched().splice(SSShifts.plan.sched().findIndex(s => s.at === 'School fair test'), 1); x.date = '2027-01-23'; x.crew = [w]; x.run = w; SSApp.save(true); return x; }, r.who);
    await go('#/events/p17ev', 'manager');
    n = await page.locator('main button', { hasText: /^Give .* a shift/ }).count();
    ok(n === 1, 'H. no shift: one "Give X a shift" offer, not two (' + n + ' ' + flat(await page.locator('main .evfaircard').innerText()).slice(0, 200) + ')');
    // the fair's cash and card
    await set(() => { const S = SSApp.state(), cf = (S.cashflow[S.site] = S.cashflow[S.site] || {}); cf.days = cf.days || {}; cf.days['2027-01-02'] = { total: 1800, cash: 500, card: 1300, lines: [{ p: 'School fair test', ev: 'p17ev', total: 1800, cash: 500, card: 1300 }] }; const x = S.events.find(y => y.id === 'p17ev'); x.date = '2027-01-02'; SSApp.save(true); });
    await go('#/events/p17ev', 'manager');
    t = flat(await page.locator('main .evfaircard').innerText());
    ok(/Cash \$500\.00 · Card \$1,300\.00/.test(t), 'H. the event shows the fair\'s cash and card (' + t.slice(0, 160) + ')');
  });

  await step('I', async () => {
    await set(() => { const S = SSApp.state(); S.safe = S.safe || {}; delete S.safe[S.site]; SSApp.save(true); });
    await go('#/safe', 'manager');
    await page.locator('select[name=k]').selectOption('count');
    await page.locator('input[name=amt]').fill('800');
    await page.locator('main form button[type=submit]').last().click();
    await page.waitForTimeout(500);
    const t = await txt();
    ok(/Safe count · Starting count/.test(t) && !/Difference/.test(t), 'I. the first safe count reads "Starting count", not a difference');
    await page.locator('select[name=k]').selectOption('count');
    await page.locator('input[name=amt]').fill('790');
    await page.locator('main form button[type=submit]').last().click();
    await page.waitForTimeout(500);
    ok(/Difference · Safe count was \$790\.00, expected \$800\.00/.test(await txt()), 'I. a later count still shows the difference');
  });

  ok(!errs.length, 'no page errors ' + errs.join(' | ').slice(0, 300));
  await b.close();
  done();
})();

function done() {
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
}
