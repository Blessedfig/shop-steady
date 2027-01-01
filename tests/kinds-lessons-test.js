// Jan 1 2027 (bot reports k04 coffee shop, k08 home cleaning, k12 game shop): courses, lessons, guides and the reasons
// library fit the kind of business.
//   1. Front desk and Safety courses: a kind's own lessons and questions, no book lines, no longer than the bookstore's,
//      the same course ids, and a pass saved before still counts; every question has a right answer on its list
//   2. How business works: book, basement and counter lessons only where they fit, and the count follows the list
//   3. Expert on Learn: one plain link to How business works stays
//   4. course text names screens by their live title, with a link that opens
//   5. guides: book vendors only for a bookstore, game vendors for a game shop, Wisconsin papers only in Wisconsin
//   6. Store Sim, the register guide and Going downstairs wait where there is no shop
//   7. a wrong quiz answer doesn't say "Not saved"
//   8. skills and the first-days plan for work at the customer's place; a bookstore's lists are unchanged
// Run: node tests/kinds-lessons-test.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-01T12:00:00') });
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelectorAll('main details').forEach(d => { d.open = true; })); await page.waitForTimeout(50); };
  const main = () => page.locator('main').innerText();
  const kind = (k, tier) => page.evaluate(([k, t]) => { SSApp.setSiteType('main', k); SSApp.state().tier = t || 'owner'; SSApp.save(true); }, [k, tier]);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && SSApp.trainingCourse && SSApp.lessonFits && SSApp.guideFits && SSApp.storeSim && SSApp.skills && window.SSRamp && SSRamp.TRACKS.week && SSApp.VIEWS.safetyplan, null, { timeout: 20000 });
  const KINDS = ['bookstore', 'cafe', 'bakery', 'cleaning', 'lawn', 'games', 'boutique', 'salon'];
  const BOOKY = /\bbooks?\b|bookstore|\bISBN\b|\bcomic|basement|[{}]/i;

  // ---------- 1 + 4. courses ----------
  await page.evaluate(() => { const T = SSApp.state().training = SSApp.state().training || {}; T.done = Object.assign(T.done || {}, { frontdesk: { Zed: '2026-12-01T12:00:00Z' } }); });
  const all = {};
  for (const k of KINDS) { await kind(k); all[k] = await page.evaluate(() => ['frontdesk', 'specialorders', 'service', 'openclose', 'safety', 'pos', 'ordering'].map(id => SSApp.trainingCourse(id)).filter(Boolean)
    .map(x => ({ id: x.id, t: x.t, l: x.lessons, q: x.quiz, links: x.lessons.map(l => l[4]).filter(Boolean).filter(h => { const v = h.split('/')[1]; return !SSApp.VIEWS[v]; }) }))); }
  const size = (k, id) => { const x = all[k].find(y => y.id === id); return x ? [x.l.length, x.q.length] : [0, 0]; };
  for (const k of KINDS) {
    const text = JSON.stringify(all[k].map(x => [x.t, x.l, x.q]));
    if (k !== 'bookstore') ok(!BOOKY.test(text), '1. ' + k + ': no book, basement or unfilled words in any course' + (BOOKY.test(text) ? ' (' + (text.match(BOOKY) || [])[0] + ')' : ''));
    ok(all[k].every(x => x.q.every(q => q[1][q[2]]) && x.l.every(l => l[0] && l[1]) && !x.links.length), '1. ' + k + ': every question has its right answer, every lesson link a screen');
    ok(all[k].every(x => size(k, x.id)[0] <= size('bookstore', x.id)[0] && size(k, x.id)[1] <= size('bookstore', x.id)[1]), '1. ' + k + ': no course is longer than the bookstore\'s');
  }
  const has = (k, id, re) => re.test(JSON.stringify((all[k].find(x => x.id === id) || {}).l || []));
  ok(has('cafe', 'safety', /steam/i) && has('cafe', 'safety', /20 seconds/) && has('cafe', 'safety', /48 hours/) && has('cafe', 'safety', /[Ww]et floor/), '1. cafe safety: steam, handwashing, sick, wet floors');
  ok(has('cleaning', 'safety', /Unsafe home/) && has('cleaning', 'safety', /ammonia/) && has('cleaning', 'safety', /Ladders/) && has('cleaning', 'safety', /[Dd]og/) && has('cleaning', 'safety', /Check in and out/), '1. cleaning safety: unsafe home, bleach, ladders, dogs, check in and out');
  ok(has('lawn', 'safety', /Unsafe home/) && !has('lawn', 'safety', /ammonia/), '1. lawn: the crew lessons without the indoor cleaning ones');
  ok(has('games', 'frontdesk', /Help someone pick a game/) && has('cleaning', 'frontdesk', /Top to bottom/) && has('cafe', 'frontdesk', /Make the basics/), '1. day 1: each kind\'s own first lessons');
  ok(!all.cleaning.some(x => ['pos', 'specialorders'].includes(x.id)) && all.games.some(x => x.id === 'specialorders'), '1. no register course without a counter; a game shop has special orders');
  const order = all.boutique.find(x => x.id === 'frontdesk').l.find(l => l[0] === 'Special orders');
  ok(/Open Take a customer order\./.test(order[1]) && order[4] === '#/neworder', '4. an order step names and links the screen that kind has');
  ok(/Open Order a book for a customer\./.test(all.bookstore.find(x => x.id === 'frontdesk').l.find(l => l[0] === 'Special orders')[1]), '4. a bookstore keeps its own order screen');
  ok(await page.evaluate(() => !!SSApp.state().training.done.frontdesk.Zed) && KINDS.every(k => all[k].some(x => x.id === 'frontdesk')), '1. course ids and a saved pass stay');

  // ---------- 2. lessons ----------
  const counts = {};
  for (const k of ['bookstore', 'cafe', 'cleaning', 'games']) { await kind(k); await go('#/basics'); const ids = await page.evaluate(() => [...document.querySelectorAll('main a.bas-item')].map(a => a.getAttribute('href').split('/').pop())), t = await main();
    await go('#/learn'); counts[k] = { ids, said: +((await main()).match(/of (\d+)\s*lessons done/) || [])[1], t }; }
  ok(['bookstore', 'cafe', 'cleaning', 'games'].every(k => counts[k].said === counts[k].ids.length), '2. "N lessons done" counts the lessons shown: ' + Object.entries(counts).map(([k, x]) => k + ' ' + x.said).join(', '));
  ok(counts.bookstore.ids.includes('rarebooks') && counts.bookstore.ids.includes('downstairs') && ['cafe', 'cleaning', 'games'].every(k => !['rarebooks', 'buyused', 'downstairs', 'adult18', 'bookmix'].some(x => counts[k].ids.includes(x))), '2. book, basement and 18+ lessons only for a bookstore');
  ok(!['drawer', 'scanner', 'shopifyconnect', 'takeorder'].some(x => counts.cleaning.ids.includes(x)) && counts.cafe.ids.includes('drawer'), '2. no drawer, scanner or Shopify lessons without a counter');
  ok(!/\bbooks\b|bookstore/i.test(counts.games.t), '2. the game shop\'s lesson list has no books');

  // ---------- 3. Expert ----------
  await kind('cafe'); await page.evaluate(() => SSApp.setHelpLevel('expert')); await go('#/learn');
  ok(await page.locator('main .learnplain a[href="#/basics"]').count() === 1, '3. Expert: one plain link to How business works');
  await page.evaluate(() => SSApp.setHelpLevel('new'));

  // ---------- 5. guides ----------
  const gl = {}; for (const k of ['bookstore', 'cafe', 'games']) { await kind(k); await go('#/guides'); gl[k] = await main(); }
  ok(/Penguin|HarperCollins/.test(gl.bookstore) && !/Penguin|HarperCollins|Bookazine/.test(gl.cafe + gl.games), '5. book vendors only for a bookstore');
  ok(/Games Workshop/.test(gl.games) && !/Games Workshop/.test(gl.cafe), '5. a game shop has the game vendors');
  await kind('cafe'); await go('#/vendorbasics'); const vb = await main();
  ok(!/Hachette|PRH|Scholastic|Bookazine|Co-op money/.test(vb) && /Net 30/.test(vb), '5. How vendor accounts work: no publishers, terms still there');
  const st = await page.evaluate(() => { const real = SSApp.taxState; SSApp.taxState = () => ({ code: 'MN', wi: false, picked: true }); const o = { name: SSApp.guideName(SSApp.guideData.guides.permit), s211: SSApp.guideFits(SSApp.guideData.guides.s211) }; SSApp.taxState = real; return o; });
  ok(/your state/.test(st.name) && !/Wisconsin/.test(st.name) && !st.s211, '5. outside Wisconsin: "your state" permit, no S-211 (' + st.name + ')');

  // ---------- 6. screens that wait ----------
  const on = {}; for (const k of ['bookstore', 'games', 'cafe', 'cleaning']) { await kind(k); on[k] = await page.evaluate(() => ['sim', 'posguide', 'scanner', 'downstairs'].filter(v => SSApp.viewOn(v))); }
  ok(on.bookstore.length === 4 && on.games.includes('sim') && !on.cafe.includes('sim') && !on.cafe.includes('downstairs') && !on.cleaning.length, '6. Store Sim, register guide, scanner, downstairs: ' + JSON.stringify(on));
  await kind('games'); const ev = await page.evaluate(() => { const E = SSApp.storeSim.EVENTS; return JSON.stringify(Array.from({ length: 12 }, () => E.sale()).concat([E.hold(), E.returns(), E.margin(), E.phone(), E.vendor()])); });
  ok(!/\bbook|manga|paperback|hardcover|novel/i.test(ev), '6. Store Sim at a game shop sells no books');
  await kind('cleaning'); await go('#/safetyplan'); ok(!/[Bb]asement|book/.test(await main()) && /Unsafe home/.test(await main()), '6. a crew\'s safety plan is about the homes they work in');

  // ---------- 7. quiz ----------
  await kind('cafe'); await go('#/course/safety');
  await page.evaluate(() => { const c = SSApp.trainingCourse('safety'); c.quiz.forEach((q, i) => { const pick = i === 1 ? (q[2] + 1) % q[1].length : q[2]; document.querySelector(`main input[name=q${i}][value="${pick}"]`).click(); }); });
  await page.locator('main form button[type=submit]').click(); await page.waitForTimeout(100);
  const ns = await page.locator('main .notsaved').allInnerTexts();
  ok(ns.length === 1 && /^Not yet: look again at question 2/.test(ns[0]), '7. a wrong answer: "' + ns.join('') + '"');

  // ---------- 8. skills and the first days ----------
  const plan = k => page.evaluate(() => { const P = { id: 'p', who: 'Zed', tier: 'staff', start: '2027-01-01', done: {}, mode: 'new' }; const f = tr => SSRamp.status(Object.assign({}, P, { track: tr })).days.map(d => [d.d.t, d.ts.map(t => t.t)]);
    return { staff: JSON.stringify(f('staff')), week: JSON.stringify(f('week')), day1: f('week')[0][0], skills: SSApp.skills.TASKS.map(t => t[0]) }; });
  await kind('bookstore'); const pb = await plan(); await kind('cleaning'); const pc = await plan(); await kind('cafe'); const pf = await plan();
  ok(pb.day1 === 'Counter and cash' && /"Front desk basics"/.test(pb.staff) && pb.skills.includes('drawer') && !pb.skills.includes('job'), '8. a bookstore\'s plan and skills as before');
  ok(pc.day1 === 'Your first job' && !/register|drawer|special order|delivery/i.test(pc.staff + pc.week) && pc.skills.includes('job') && !pc.skills.some(x => ['drawer', 'returns', 'receiving', 'opening'].includes(x)), '8. cleaning: no counter jobs in the plan or skills');
  ok(/First days behind the counter/.test(pf.staff) && !/Special orders/.test(pf.staff), '8. cafe: the plan names its own course');
  await kind('games'); await go('#/stories'); ok(!/bookstore/i.test(await main()), '8. the bookstore story is a bookstore\'s');
  await go('#/why'); const why = await main(); ok(!/bookstore|booksell|librar/i.test(why) && /Empty shelves/.test(why), '8. the reasons library: no bookstore studies for a game shop');

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
