// The security read of the other-kinds branch (Jan 1 2027), ten fixes: a cash sales fix by staff waits for the owner, first aid
// with "books" in the words, bleach with anything, a freezer's own limit, self-harm words saved nowhere, private customer
// addresses, stock updates by managers with a record, waste kept when removed, "Gets tips" after the owner's OK, late list kept.
// Run: node tests/kinds-sec224-test.js [screenshot folder]
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (err) { console.log('SKIP: no playwright'); return; }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 600, height: 960 }, serviceWorkers: 'block' });
  await c.route('https://shop.test/**', rt => { const u = new URL(rt.request().url()); let q = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (q.endsWith('/')) q += 'index.html';
    const fl = path.join(ROOT, q); if (!fs.existsSync(fl)) return rt.fulfill({ status: 404, body: 'nf' });
    rt.fulfill({ status: 200, body: fs.readFileSync(fl), contentType: types[path.extname(fl)] || 'application/octet-stream' }); });
  await c.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
  const page = await c.newPage(); const errs = [];
  page.on('pageerror', x => errs.push(x.message)); page.on('dialog', d => d.accept());
  await page.clock.install({ time: new Date('2027-01-04T15:00:00') });
  const shot = n => OUT ? page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true }) : null;
  const go = async hash => { await page.evaluate(hs => { location.hash = '#/x'; location.hash = hs; SSApp.route(); }, hash); await page.waitForTimeout(400); };
  const main = () => page.locator('main').innerText();
  const set = (kind, inv, more) => page.evaluate(([kind, inv, more]) => { const S = SSApp.state(); SSApp.setSiteType('main', kind); S.inv.main = inv; S.oneoff = {}; S.scans = undefined; Object.assign(S, more || {}); SSApp.save(true); }, [kind, inv, more]);
  await page.goto('https://shop.test/shop-steady/app/?demo#/home'); await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  await page.waitForFunction(() => SSApp.VIEWS.count && SSApp.VIEWS.away && SSApp.VIEWS.customers && SSApp.VIEWS.till && SSApp.safetyAsk && SSApp.wasteCard && SSApp.teamOKRows && SSApp.knowAsk, null, { timeout: 20000 });
  const tier = x => page.evaluate(x => { SSApp.state().tier = x; SSApp.save(true); }, x);
  const press = n => page.locator('main').getByRole('button', { name: n }).first().click().then(() => page.waitForTimeout(250));
  await tier('owner');

  // ---------- 1: cash sales typed wrong ----------
  const sess = () => page.evaluate(() => { const S = SSApp.state(); return S.till.sites[S.site].sessions.slice(-1)[0]; });
  const count = who => page.evaluate(who => { const S = SSApp.state(), st = S.till.sites[S.site], t = m => new Date(Date.now() - m * 60000).toISOString(), me = who || SSApp.me(); (S.till.trained = S.till.trained || {})[me] = true;
    st.allow = 5; st.float = 150; st.sessions = [{ id: 'c1', who: me, inAt: t(240), inTotal: 150, inWant: 150, events: [], sales: 100, refunds: 0, closedBy: me, closeAt: t(2), outTotal: 290, expected: 250, diff: 40, left: 150, toSafe: 140 }]; SSApp.save(true); }, who);
  await go('#/till'); await tier('staff'); await count(); await go('#/till');
  const fix = async v => { await page.locator('main details.recountout summary').click(); await press(/Cash sales typed wrong/); await page.locator('main input[name=resales]').fill(v); await press('Save the recount'); };
  await fix('140'); let o = await sess();
  ok(o.sales === 100 && o.expected === 250 && o.diff === 40 && o.recountOut.salesNew === 140 && o.recountOut.salesWas == null, '1. staff: the count keeps its sales, and the fix is a request');
  ok(/Cash sales should be \$140\.00, not \$100\.00: waiting for the owner/.test(await main()), '1. staff see it waits for the owner'); await shot('1-staff');
  ok(await page.locator('main .salesask').count() === 0, '1. and have no OK button');
  await tier('owner'); await go('#/drawerlog'); ok(/typed wrong: \$140\.00, not \$100\.00/.test(await main()), '1. the owner sees it on Drawer counts'); await shot('1-owner');
  await press('No'); o = await sess(); ok(o.sales === 100 && o.diff === 40 && o.recountOut.salesNo && await page.locator('main .salesask').count() === 0, '1. No leaves it');
  await page.evaluate(() => { const S = SSApp.state(), x = S.till.sites[S.site].sessions[0]; delete x.recountOut.salesNo; SSApp.save(true); });
  await go('#/till'); await page.evaluate(() => document.querySelectorAll('main details').forEach(d => (d.open = true))); await press('OK, change it');
  o = await sess(); ok(o.sales === 140 && o.expected === 290 && o.diff === 0 && o.recountOut.salesWas === 100 && o.recountOut.want === 250 && o.recountOut.salesOk && /^Reviewed by/.test(o.note), '1. OK changes the sales, and the first figures stay');
  await count(); await tier('manager'); await count(); await go('#/till'); await fix('140'); o = await sess(); ok(o.sales === 140 && o.diff === 0 && o.recountOut.salesWas === 100, '1. a manager fixes it at once, as before');
  await tier('owner');

  // ---------- 2, 3: first aid and bleach ----------
  const ids = l => page.evaluate(l => l.map(q => { const e = SSApp.emergency(q), s = SSApp.safetyAsk(q); return (e && e.id) || (s && s.id) || '-'; }), l);
  const all = async (l, want, m) => { const r = await ids(l); ok(r.every(x => x === want), m + ': ' + l.filter((x, i) => r[i] !== want).join(' / ')); };
  await all(['a customer tripped over a box of books and is bleeding', 'tripped over a box of books and is bleeding', 'someone fell by the comics', 'customer looking for a book fell and is bleeding', 'do you have bandages in stock, she is bleeding'], 'hurtnow', '2. first aid comes up with "books" in the words');
  await all(['someone is choking by the book table'], 'body', '2. and 911'); await all(['someone has a gun in the comic aisle'], 'danger', '2. and a threat');
  await all(['do you have a book about suicide', 'a book about suicide', 'where are the books about dog bites', 'is Bleeding Hearts in stock', 'do you carry the novel heart attack', 'do you sell books on mixing bleach and ammonia'], '-', '2. a real lookup stays a lookup');
  await all(['can I use bleach and vinegar', 'bleach with water and vinegar', 'bleach then ammonia on the floor', 'can I put dish soap in with the bleach', 'mix bleach with vinegar'], 'mix', '3. bleach with another cleaner warns');
  await all(['can i mix bleach and water', 'can I use bleach in the toilet', 'how long does bleach spray sit', 'is vinegar better than bleach'], '-', '3. bleach alone does not');

  // ---------- 4: freezer ----------
  await set('cafe', [], { upkeep: {} }); await page.evaluate(() => { const S = SSApp.state(); S.shifts.checks = {}; S.shifts.lists = {}; if (S.facts) S.facts.routines = []; SSApp.save(true); });
  await go('#/checklists'); await page.locator('main .seg button[data-part=open]').click(); await page.waitForTimeout(250);
  const box = page.locator('main .cl-tempbox').first(), num = box.locator('input[type=number]'), step = page.locator('main .cl-steps .checkrow', { hasText: '41°F' }).first().locator('input');
  await box.getByRole('button', { name: '+ Another fridge' }).click(); await num.nth(0).fill('38'); await num.nth(1).fill('30'); await box.getByLabel('This is a freezer').nth(1).check();
  ok(/Freezer 2/.test(await box.innerText()), '4. the tick names it a freezer'); await box.getByRole('button', { name: 'Save reading' }).click(); await page.waitForTimeout(300);
  let t = await page.locator('main .cl-warm').innerText();
  ok(!await step.isChecked() && /Too warm: 30°F \(freezer\)\. A freezer stays at 0°F or colder/.test(t) && !/41/.test(t), '4. a freezer at 30°F is too warm'); await shot('4-freezer');
  await page.locator('main .cl-tempmore button').click(); ok(await box.getByLabel('This is a freezer').nth(1).isChecked() && !await box.getByLabel('This is a freezer').nth(0).isChecked(), '4. the tick is remembered');
  await num.nth(0).fill('38'); await num.nth(1).fill('-2'); await box.getByRole('button', { name: 'Save reading' }).click(); await page.waitForTimeout(400);
  ok(await step.isChecked() && await page.locator('main .cl-warm').count() === 0 && /30°F \(freezer\).*TOO WARM/.test(await page.locator('main .cl-temps').evaluate(e => e.textContent)), '4. -2°F is fine, and the record keeps both');
  await go('#/checklists'); ok(/38°F, -2°F \(freezer\)/.test(await main()) && await page.locator('main .cl-warm').count() === 0, '4. also after a redraw');

  // ---------- 8: waste ----------
  await set('cafe', [{ sku: 'M', t: 'Whole milk', have: 7, src: 'stock' }], { upkeep: {} }); await tier('staff');
  const mine = async () => { await go('#/home'); await page.evaluate(() => { const d = SSApp.h('div', { class: 'up-wastelog' }, SSApp.wasteBox('log waste', { stock: true })); document.querySelector('main').prepend(d); d.querySelector('details').open = true; }); }; await mine(); // staff have it under the closing step
  const log = async (x, n) => { const d = page.locator('main .up-wastelog .cl-waste'); if (!await d.evaluate(e => e.open)) await d.locator('summary').click(); const i = d.locator('input'); await i.nth(0).fill(x); await i.nth(1).fill(n); await d.getByRole('button', { name: 'Save' }).click(); };
  const W = () => page.evaluate(() => SSApp.state().upkeep.main.waste), have = () => page.evaluate(() => SSApp.state().inv.main[0].have);
  await log('whole milk', '2'); await log('Muffin', '1'); await press('Remove from the list: Muffin');
  ok((await W()).length === 2 && (await W())[1].gone && (await W())[1].gone.by, '8. removed is marked, with who, not deleted');
  await page.evaluate(() => { const w = SSApp.state().upkeep.main.waste[0]; w.off = 2; SSApp.state().inv.main[0].have = 5; SSApp.save(true); }); await mine();
  ok(await page.getByRole('button', { name: /Remove from the list: whole milk/ }).count() === 0, '8. staff can\'t remove what came off stock');
  await tier('owner'); await go('#/stock'); ok(/Removed from the list: 1/.test(await page.locator('main .up-waste').evaluate(e => e.textContent)), '8. the owner sees what was removed');
  await page.locator('main .up-wastelog .cl-waste summary').click(); await press('Remove from the list: whole milk'); const w0 = (await W())[0]; ok(await have() === 7 && w0.gone && w0.gone.back === 2 && !w0.off, '8. a manager\'s removal puts it back in stock, once');

  // ---------- 7: stock updates ----------
  await set('games', [{ sku: '111111111111', barcode: '111111111111', t: 'Dice', have: 5, src: 'stock' }, { sku: '222222222222', barcode: '222222222222', t: 'Cards', have: 9, src: 'stock' }], { count: { raw: { 111111111111: 3 }, zeroMissing: true, src: {}, merged: [] } });
  await tier('lead'); await go('#/count'); await page.waitForTimeout(500);
  ok(/A store manager or the owner updates the stock list/.test(await main()) && await page.getByRole('button', { name: 'Update my stock list' }).count() === 0 && !/Set anything nobody counted/.test(await main()), '7. a shift lead counts but does not change the stock list');
  await tier('owner'); await go('#/count'); await page.waitForTimeout(500); await press('Update my stock list'); const sl = await page.evaluate(() => [SSApp.state().scans.stockLog[0], SSApp.state().inv.main.map(x => x.have)]);
  ok(sl[0].by && sl[0].at && sl[0].zero && JSON.stringify(sl[0].was) === '[["Dice",5,3],["Cards",9,0]]' && sl[1].join() === '3,0', '7. who, when and the old counts are kept: ' + JSON.stringify(sl));
  ok(/Past stock updates: 1/.test(await main()) && /Cards: 9 → 0/.test(await page.locator('main .stocklog').evaluate(e => e.textContent)), '7. and shown');
  await page.locator('#toasttray').getByRole('button', { name: 'Undo' }).click(); ok(await page.evaluate(() => SSApp.state().inv.main[1].have === 9 && !!SSApp.state().scans.stockLog[0].undone), '7. Undo puts the counts back and says so in the record');

  // ---------- 6: addresses ----------
  await set('cleaning', []); await page.evaluate(() => { const S = SSApp.state(); S.people.customers.main = [{ id: 'k1', n: 'Customer One', email: '', phone: '', bday: '', likes: '', notes: '', orders: [], addr: '1 Sample Road' }]; SSApp.save(true); });
  await tier('staff'); await go('#/customers'); ok(!/1 Sample Road/.test(await main()) && await page.locator('main input[name=addr]').count() === 0, '6. staff see no address and have no box for it');
  const P = () => page.evaluate(() => JSON.stringify(SSApp.state().people)), C = () => page.evaluate(() => SSApp.state().custmem.main.addr);
  await tier('manager'); await go('#/customers'); ok(!/Sample Road/.test(await P()) && (await C()).k1 === '1 Sample Road' && /1 Sample Road/.test(await main()), '6. an old address moves out of people when a manager opens it');
  const nf = page.locator('main form', { hasText: 'Add a customer' }); await nf.locator('[name=n]').fill('Customer Two'); await nf.locator('[name=addr]').fill('2 Sample Road'); await nf.getByRole('button', { name: 'Add customer' }).click(); await page.waitForTimeout(200);
  await page.locator('main .card', { hasText: 'Customer One' }).last().locator('summary', { hasText: 'Edit' }).click(); const ef = page.locator('main .card', { hasText: 'Customer One' }).last().locator('form'); await ef.locator('[name=addr]').fill('3 Sample Road'); await ef.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(200);
  ok(!/Sample Road/.test(await P()) && Object.values(await C()).sort().join() === '2 Sample Road,3 Sample Road', '6. added and changed addresses go to the private area'); await shot('6-customers');

  // ---------- 5: self-harm words ----------
  await set('cafe', []); await tier('staff'); const WORDS = 'i want to die zqx'; const everywhere = () => page.evaluate(() => JSON.stringify(SSApp.state()) + JSON.stringify(Object.assign({}, localStorage)));
  await go('#/away/other'); const q = page.getByLabel('What do you need to know?'); await q.fill(WORDS); await page.getByRole('button', { name: 'Ask', exact: true }).click(); await page.waitForTimeout(300);
  t = await page.locator('main .selfhelp').innerText(); ok(/988/.test(t) && /911/.test(t) && /was not saved or sent/.test(t), '5. 988, 911 and "not saved"'); await shot('5-self');
  ok(!/zqx/.test(await everywhere()), '5. saved nowhere: not the notes, the questions or a draft');
  const asks = () => page.evaluate(() => SSApp.state().knowhow.asks.filter(a => /Can we talk today/.test(a.q)).length), n0 = await asks();
  await page.getByRole('button', { name: 'Tell the owner' }).click(); await page.waitForTimeout(200); ok(n0 === 0 && await asks() === 1 && !/zqx/.test(await everywhere()), '5. Tell the owner sends only "Can we talk today", after a tap');
  await go('#/away/rudeme'); await page.getByLabel('What happened (a few words)').fill(WORDS); await press(/Send to the owner/); ok(await page.locator('main .selfhelp').count() === 1 && !/zqx/.test(await everywhere()), '5. the same in a note');
  await go('#/away/discount'); await page.locator('main label.f input[type=number]').first().fill('5'); { const n = page.locator('main label.f', { hasText: /^Note/ }).locator('input, textarea').first(); await n.fill(WORDS); await page.locator('main .chkbtn').click(); } await page.waitForTimeout(200); ok(await page.locator('main .selfhelp').count() === 1 && !/zqx/.test(await everywhere()), '5. and in an amount\'s note');

  // ---------- 9: Gets tips ----------
  await tier('owner'); await page.evaluate(() => { const S = SSApp.state(); S.pay = S.pay || {}; S.pay.teamOK = { main: [{ id: 'x1', kind: 'add', t: 'Add Test Hire?', by: 'A manager', at: new Date().toISOString(), np: { id: 'np1', n: 'Test Hire', tier: 'staff' }, rate: 5, em: '', tipped: true }] }; SSApp.save(true); });
  await page.evaluate(() => { const r = SSApp.teamOKRows()[0]; document.querySelector('main').append(r); [...r.querySelectorAll('button')].find(b => b.textContent === 'OK it').click(); }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => SSApp.state().pay.people.np1.tipped === true && SSApp.state().shifts.team.main.some(p => p.id === 'np1')), '9. "Gets tips" is set when the owner OKs the hire');
  await page.evaluate(() => { SSApp.state().pay.teamOK.main = []; }); await tier('manager'); await go('#/team'); const af = page.locator('main form.addperson');
  await af.evaluate(e => { for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
  await af.locator('[name=n]').fill('Second Hire'); await af.locator('[name=rate]').fill('99'); await af.locator('[name=tipped]').check(); await af.locator('[name=pin]').fill('8642'); await af.getByRole('button', { name: 'Add to team' }).click(); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const a = SSApp.state().pay.teamOK.main[0]; return !!a && a.np.n === 'Second Hire' && a.tipped === true; }), '9. and it travels with the manager\'s ask');

  // ---------- 10: today's note ----------
  await tier('owner'); const day = await page.evaluate(() => SSApp.isoDay(new Date()));
  await page.evaluate(d => { const S = SSApp.state(); S.shifts.dayNote = { main: { [d]: { t: 'Ana is running late: here by 4 PM', by: 'x', at: '', late: [{ who: 'Ana', by: '16:00' }] } } }; SSApp.save(true); }, day);
  const note = () => page.evaluate(d => SSApp.state().shifts.dayNote.main[d], day);
  const edit = async v => { await go('#/schedule'); await page.locator('main .daynotebtn[aria-label^="Change the note"]').first().click(); await page.locator('main input[name=daynote]').fill(v); await press('Save note'); };
  await edit('Ana is running late: here by 4 PM · Book club 6:30'); let n = await note(); ok(/Book club/.test(n.t) && n.late && n.late[0].by === '16:00', '10. editing today\'s note keeps who is late');
  await edit('Book club 6:30'); n = await note(); ok(!n.late, '10. taking the name out takes it off');
  await page.locator('#toasttray').getByRole('button', { name: 'Undo' }).last().click(); n = await note(); ok(n.late && n.late.length === 1, '10. and Undo brings it back');

  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close(); console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
