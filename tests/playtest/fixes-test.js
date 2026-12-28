// Regression checks for the bugs the Dec 9 bot playtest found (signed in, local Postgres, never live data).
//   PG_MODULE=... PGDATABASE=pt_fix node tests/playtest/fixes-test.js   (database seeded 'lived', see run.sh / seed.js)
const { chromium } = require('playwright');
const path = require('path');
const B = require('../data-safety/bridge.js');
const ROOT = path.resolve(__dirname, '../..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const server = async k => ((await B.q('select data from app_docs where key=$1', [k])).rows[0] || {}).data;
(async () => {
  const br = await chromium.launch();
  const dev = async (email, mobile) => { const ctx = await B.newDevice(br, ROOT, mobile ? {viewport:{width:390, height:844}, hasTouch:true, isMobile:true} : {});
    await ctx.addInitScript(() => { try { localStorage.setItem('sspw-later', String(Date.now())); } catch(e){} }); // "Not now" on the password offer
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERR', e.message)); await B.signIn(p, email); return p; };
  const go = async (p, hash) => { await p.evaluate(x => { location.hash = x; }, hash); await p.waitForTimeout(700); };
  const text = p => p.evaluate(() => document.querySelector('main').innerText);

  // 1. Kayla (staff login linked to Kayla) ticks the opening checklist: the tick is hers, not the first staff member's.
  const K = await dev('staff@test.local', true);
  await go(K, '#/checklists');
  await K.evaluate(() => { const b = [...document.querySelectorAll('.seg button')].find(x => /Opening/.test(x.textContent)); if (b) b.click(); });
  await K.waitForTimeout(400);
  const i = await K.evaluate(() => { const bs = [...document.querySelectorAll('.cl-steps input[type=checkbox]')], k = bs.findIndex(b => !b.checked); bs[k].click(); return k; }); await K.waitForTimeout(800);
  const row = await K.evaluate(k => document.querySelectorAll('.cl-steps .checkrow')[k].innerText, i);
  ok(/Kayla/.test(row) && !/Sam/.test(row), 'checklist tick credited to Kayla (' + row.replace(/\s+/g, ' ').slice(0, 80) + ')');

  // 2. A double tap on Clock in leaves her clocked in.
  await go(K, '#/home');
  if (await K.evaluate(() => [...document.querySelectorAll('main button')].some(x => x.textContent.trim() === 'Clock out'))){ // left on by an earlier run
    await K.evaluate(() => [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Clock out').click()); await K.waitForTimeout(3000); }
  await K.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Clock in'); b.click(); });
  await K.waitForTimeout(150);
  await K.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => /^Clock (in|out)$/.test(x.textContent.trim())); if (b) b.click(); });
  await K.waitForTimeout(500);
  const onClock = await K.evaluate(() => (SSApp.state().shifts.punches[SSApp.state().site] || []).some(p => p.pid === 'p-kay' && !p.out));
  ok(onClock, 'double tap on Clock in: still clocked in');

  // 3. Owner: People headline counts hours, not minutes.
  const O = await dev('owner@test.local');
  await go(O, '#/people');
  const ppl = await text(O); const m = ppl.match(/([\d.,]+) hours worked this week/);
  ok(m && parseFloat(m[1].replace(/,/g, '')) < 100, 'People headline hours look like hours (' + (m ? m[0] : 'not shown') + ')');

  // 4. Expense: $0 refused, a huge amount needs a second tap, Remove + Undo work.
  await go(O, '#/expenses');
  const add = async amt => O.evaluate(a => { const f = document.querySelector('main form'); f.querySelector('[name=amt]').value = a; f.requestSubmit(); }, amt);
  const n0 = await O.evaluate(() => SSApp.state().exp.length);
  await add('0'); await O.waitForTimeout(300);
  ok(await O.evaluate(() => SSApp.state().exp.length) === n0, '$0 expense refused');
  await add('99999999'); await O.waitForTimeout(300);
  ok(await O.evaluate(() => SSApp.state().exp.length) === n0, '$99,999,999 waits for a second tap');
  await add('99999999'); await O.waitForTimeout(600);
  ok(await O.evaluate(() => SSApp.state().exp.length) === n0 + 1, 'second tap saves it');
  await O.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => /Remove the \$99,999,999/.test(x.getAttribute('aria-label') || '')); b.click(); });
  await O.waitForTimeout(400);
  ok(await O.evaluate(() => SSApp.state().exp.length) === n0, 'Remove takes the expense out');
  await O.evaluate(() => [...document.querySelectorAll('.toast button')].find(b => b.textContent === 'Undo').click()); await O.waitForTimeout(400);
  ok(await O.evaluate(() => SSApp.state().exp.length) === n0 + 1, 'Undo brings it back');

  // 5. Store mode: a menu tap to Money asks for a manager PIN instead of opening.
  await O.evaluate(() => localStorage.setItem('shop-steady-kiosk', SSApp.state().site));
  await go(O, '#/home'); await go(O, '#/expenses'); const locked = await text(O);
  ok(/A manager opens this one/.test(locked), 'store mode: Expenses waits for a manager PIN');
  await O.evaluate(() => localStorage.removeItem('shop-steady-kiosk'));

  // 6. Outside service down: plain words, no backend names.
  const msg = await O.evaluate(async () => (await SSApp.fnErr('doc-import', {name:'FunctionsHttpError', message:'x', context:{status:404, json: async () => { throw 1; }}})).msg);
  ok(!/Supabase|deployed|doc-import/.test(msg) && /switched on/.test(msg), 'outside service message in plain words: ' + msg);

  // 7. Order a book while the lookup is unreachable: the request is saved with the name and number.
  await go(O, '#/wantbook');
  await O.evaluate(() => { const ta = document.querySelector('main textarea'); ta.value = 'Fourth Wing by Rebecca Yarros';
    const ins = [...document.querySelectorAll('main input[type=text]')]; ins.find(i => /name/i.test(i.getAttribute('aria-label'))).value = 'Tyler Novak'; ins.find(i => /Phone/i.test(i.getAttribute('aria-label'))).value = '715-555-0199';
    [...document.querySelectorAll('main button')].find(b => b.textContent.trim() === 'Find it').click(); });
  await O.waitForTimeout(2500);
  const saveBtn = await O.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => /Save it as a request/.test(x.textContent)); if (b){ b.click(); return b.textContent; } return ''; });
  ok(/Tyler Novak/.test(saveBtn), 'lookup down offers "Save it as a request for Tyler Novak"');
  await O.waitForTimeout(500);
  const w = await O.evaluate(() => ((SSApp.state().wants || {}).list || []).find(x => /Fourth Wing/.test(x.text)));
  ok(w && w.name === 'Tyler Novak' && /0199/.test(w.contact), 'request saved with name and phone');

  // 8. Receiving: type Received then Damaged in a row (focus moves between boxes): both are kept.
  await go(O, '#/receiving');
  const rid = await O.evaluate(() => { const S = SSApp.state(), list = (S.receiving = Array.isArray(S.receiving) ? S.receiving : []);
    const x = {id:'rx1', site:S.site, ven:'Penguin Random House', ref:'', status:'arrived', at:new Date().toISOString(), by:'Olive', lines:[{id:'l1', code:'9780593798430', t:'New release', a:'', qty:0, cost:null, price:null, got:0, bad:0, quote:'', check:''}], charges:[]};
    list.push(x); SSApp.save(); return x.id; }).catch(e => null);
  await go(O, '#/shipment/' + rid);
  const ins = await O.$$('main table input[type=number]');
  if (ins.length >= 3){ await ins[1].click(); await ins[1].fill('6'); await ins[2].click(); console.log('  damaged box before typing:', JSON.stringify(await ins[2].inputValue().catch(e => 'gone'))); await O.keyboard.press('Control+A'); await O.keyboard.type('1'); await O.keyboard.press('Tab'); await O.waitForTimeout(500);
    const l = await O.evaluate(id => SSApp.state().receiving.find(x => x.id === id).lines[0], rid);
    ok(l.got === 6 && l.bad === 1, 'receiving keeps Received 6 and Damaged 1 typed in a row (' + l.got + '/' + l.bad + ')');
  } else ok(false, 'receiving lines table not found (' + ins.length + ' number boxes)');

  // 9. A device whose clock runs 2 hours fast (round 7, Dec 11): the database turns down its clock-in, but the
  //    checklist ticks made with it are kept and reach the shared copy, and she is told why in plain words.
  { const ctx = await B.newDevice(br, ROOT, {viewport:{width:390, height:844}, hasTouch:true, isMobile:true});
    await ctx.addInitScript(() => { try { localStorage.setItem('sspw-later', String(Date.now())); } catch(e){} });
    const F = await ctx.newPage(); await F.clock.install({time:new Date(Date.now() + 2 * 3600e3)});
    const toasts = []; await F.exposeFunction('ssToastSeen', t => toasts.push(t));
    await F.addInitScript(() => { new MutationObserver(() => { document.querySelectorAll('.toast,[role=status]').forEach(n => { if (n.textContent && !n.dataset.seen){ n.dataset.seen = 1; window.ssToastSeen(n.textContent); } }); }).observe(document, {subtree:true, childList:true, characterData:true}); });
    await B.signIn(F, 'staff@test.local');
    await go(F, '#/home');
    if (await F.evaluate(() => [...document.querySelectorAll('main button')].some(x => x.textContent.trim() === 'Clock out'))){
      await F.evaluate(() => [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Clock out').click()); await F.waitForTimeout(3000); }
    await F.evaluate(() => { const b = [...document.querySelectorAll('main button')].find(x => x.textContent.trim() === 'Clock in'); if (b) b.click(); });
    await go(F, '#/checklists');
    await F.evaluate(() => { const b = [...document.querySelectorAll('.seg button')].find(x => /Closing/.test(x.textContent)); if (b) b.click(); });
    await F.waitForTimeout(300);
    const before = ((await server('shifts')) || {}).checks;
    const tickIdx = await F.evaluate(() => { const bs = [...document.querySelectorAll('.cl-steps input[type=checkbox]')], k = bs.findIndex(b => !b.checked && !/Clock/i.test(b.closest('.checkrow').innerText)); bs[k].click(); return k; });
    await F.evaluate(() => SSApp.sync.flush()); await F.waitForTimeout(2500); await F.evaluate(() => SSApp.sync.flush()); await F.waitForTimeout(1500);
    const after = ((await server('shifts')) || {}).checks || {}, local = await F.evaluate(() => SSApp.state().shifts.checks || {});
    const keys = o => Object.entries(o).flatMap(([d, v]) => Object.keys(v).map(x => d + '/' + x)).sort().join(',');
    ok(keys(after) === keys(local) && keys(after) !== keys(before || {}), 'fast-clock device: checklist tick kept and saved (' + keys(after).slice(-60) + ')');
    ok(toasts.some(t => /clock looks wrong|waits for the owner or a manager to OK it/i.test(t)), 'fast-clock device: told plainly the time needs an OK or did not save (' + toasts.slice(-2).join(' | ').slice(0, 120) + ')');
    await ctx.close(); }

  await br.close(); await B.pool.end();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
