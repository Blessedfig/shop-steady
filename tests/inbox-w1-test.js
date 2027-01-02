// Run: node tests/inbox-w1-test.js [screenshot folder]
// Wave 1 (Dec 24 playtest zv259, zv260; council r119 items 1, 2, 10, 11), in the demo app:
//   1. Note for next shift: the next person sees it at the top of Today until Got it; the writer sees waiting, then seen
//   2. Asked of you (N): a question sent with I need the owner shows on the manager's and owner's Today, with Reply and
//      Done; the reply comes back under My questions; Everything at a glance counts it; More on Today no longer
//      promises a "team inbox"
//   3. Drawer counts: the sample store has finished drawer shifts; the history lists count-in, count-out, over/short and
//      who counted; a correction is added (the first number stays) and staff can't open it
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP browser part: no playwright'); return done(); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.allLoaded && SSApp.allLoaded() && SSApp.handoffCard && SSApp.askedCard && SSApp.state().shifts, null, { timeout: 20000 });
  const txt = () => page.locator('main').innerText();
  const as = async (tier, hash) => { await page.evaluate(([t, hs]) => { const S = SSApp.state(); S.tier = t; SSApp.save(true); location.hash = '#/x'; location.hash = hs; }, [tier, hash]); await page.waitForTimeout(700); };
  await page.evaluate(() => { if (SSApp.setHelpLevel) SSApp.setHelpLevel('expert'); });

  // ---------- 1. Note for next shift ----------
  await as('manager', '#/handoff');
  await page.fill('textarea[name=left]', 'Two boxes still in the back');
  await page.click('main form button[type=submit]'); await page.waitForTimeout(700);
  let t = await txt();
  ok(/Your note for the next shift/.test(t) && /Nobody has tapped Got it yet\. It stays at the top of their Today until they do\./.test(t), 'the writer sees their note waiting on Today');
  ok(!/From the last shift/.test(t), 'the writer is not asked to tap Got it on their own note');
  await as('staff', '#/home');
  const top = await page.evaluate(() => { const m = document.querySelector('main .view') || document.querySelector('main'); const ho = m.querySelector('.card.handoff'); if (!ho) return null;
    const cards = [...m.querySelectorAll('.card')]; return { idx: cards.indexOf(ho), text: ho.innerText }; });
  ok(top && top.idx === 0 && /Two boxes still in the back/.test(top.text), 'the next person sees the note as the first card on Today (' + (top && top.idx) + ')');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w1-handoff-staff.png') });
  await page.click('main .card.handoff button:has-text("Got it")'); await page.waitForTimeout(500);
  ok(!(await page.locator('main .card.handoff').count()), 'Got it clears it from Today');
  await as('manager', '#/home');
  t = await txt();
  ok(/Seen by Front desk/.test(t), 'the writer then sees who saw it');
  await page.click('main .handoffmine button:has-text("OK")'); await page.waitForTimeout(400);
  ok(!/Your note for the next shift/.test(await txt()), 'OK puts the writer\'s status away');

  // ---------- 2. Asked of you ----------
  await as('staff', '#/needowner');
  await page.fill('main textarea', 'Can I give 20% off a bent cover?');
  await page.click('main button:has-text("Send to the owner")'); await page.waitForTimeout(600);
  ok(/Asked of you/.test(await page.locator('body').innerText()), 'the sent message says where it lands (Asked of you)');
  await as('manager', '#/home');
  t = await txt();
  ok(/Asked of you \(1\)/.test(t) && /20% off a bent cover/.test(t), 'a manager sees "Asked of you (1)" on Today with the question');
  ok(!/team inbox/.test(t), 'More on Today no longer promises a "team inbox"');
  const gl = await page.evaluate(() => window.SSGlance.gather().filter(x => x.from === 'Asked of you').length);
  ok(gl === 1, 'Everything at a glance counts the question');
  await as('manager', '#/glance');
  ok(!/All clear for today/.test(await txt()), 'Everything at a glance no longer says All clear with a question waiting');
  await as('owner', '#/home');
  ok(/Asked of you \(1\)/.test(await txt()), 'the owner sees the same card');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w1-asked-owner.png'), fullPage: true });
  await page.click('main .askedcard button:has-text("Reply")');
  await page.fill('main .askedcard textarea', 'Yes, up to 20%. Write it on the receipt.');
  await page.click('main .askedcard button:has-text("Send reply")'); await page.waitForTimeout(600);
  ok(!(await page.locator('main .askedcard').count()), 'after the reply the card goes away (nothing left)');
  await as('staff', '#/needowner');
  t = await txt();
  ok(/Answered/.test(t) && /Yes, up to 20%/.test(t), 'the person who asked sees the reply under My questions');
  // Done
  await page.fill('main textarea', 'Where is the spare key?');
  await page.click('main button:has-text("Send to the owner")'); await page.waitForTimeout(600);
  await as('manager', '#/asked');
  ok(/Asked of you \(1\)/.test(await txt()) && /Answered lately/.test(await txt()), 'the full list opens at #/asked with what was answered');
  await page.click('main .askedcard button:has-text("Done")'); await page.waitForTimeout(500);
  ok(/Asked of you \(0\)/.test(await txt()), 'Done closes it');
  await as('staff', '#/needowner');
  ok(/Done/.test(await page.locator('main section[aria-label="My questions"]').innerText()), 'the asker sees it marked Done');
  await as('staff', '#/home');
  ok(!(await page.locator('main .askedcard').count()), 'staff don\'t get the Asked of you card');

  // ---------- 3. Drawer counts ----------
  await as('manager', '#/till');
  t = await txt();
  ok(!/No finished shifts yet/.test(t) && /Recent shifts/.test(t), 'Cash drawer > Recent shifts lists the sample store\'s finished shifts');
  ok(await page.locator('main a[href="#/drawerlog"]').count() > 0, 'a link to all drawer counts');
  await as('manager', '#/drawerlog');
  t = await txt();
  ok(/Counted in \$150\.00/.test(t) && /counted out/.test(t) && /(short|over)/.test(t) && /by Front desk|by [A-Z]/.test(t), 'drawer counts: count-in, count-out, over/short and who counted');
  const before = await page.evaluate(() => { const st = SSApp.state().till.sites[SSApp.state().site]; const x = st.sessions.filter(s => s.closeAt).slice(-1)[0]; return { out: x.outTotal, id: x.id }; });
  await page.locator('main .drawerfix').first().evaluate(d => { d.open = true; });
  await page.locator('main .drawerfix').first().locator('input[type=number]').fill(String(before.out + 10));
  await page.locator('main .drawerfix').first().locator('input[type=text]').fill('found a $10 bill under the tray');
  await page.locator('main .drawerfix').first().locator('button[type=submit]').click(); await page.waitForTimeout(500);
  const after = await page.evaluate(id => { const st = SSApp.state().till.sites[SSApp.state().site]; const x = st.sessions.find(s => s.id === id); return { out: x.outTotal, fixes: x.fixes }; }, before.id);
  ok(after.out === before.out + 10 && after.fixes.length === 1 && after.fixes[0].was === before.out && /\$10 bill/.test(after.fixes[0].why), 'a correction is added with the first number, who and why');
  ok(/Corrected .* → /.test(await txt()), 'the correction shows on the shift');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'w1-drawerlog.png'), fullPage: true });
  await as('staff', '#/drawerlog');
  ok(!/Counted in \$/.test(await txt()), 'staff can\'t open the drawer history');

  ok(!errs.length, 'No page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); done();
})().catch(x => { console.error(x); fails++; done(); });
function done() { console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0); }
