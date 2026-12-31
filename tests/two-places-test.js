// Run: node tests/two-places-test.js
// A store with two places (made-up numbers).
//   A. Shopify's sales count once, at the first place; the other says so (Money, Tax year, Weekly summary); all places together are unchanged
//   B. one place: nothing changes
//   C. Bring in your old system: Undo takes back what was saved where it was saved, whichever place is picked by then
const {open, ok, end} = require('./helpers-signedin.js');
const setup = two => ({setup:{version:1, data:Object.assign({main:{name:'Fig Books', quick:{done:true}, type:'retail'}}, two ? {stays:{name:'Fig Annex', quick:{done:true}, type:'retail'}} : {})}, shifts:{version:1, data:{v:1, team:{}, sched:{}, punches:{}}}});
(async () => {
  const db = {roles:{'olive@t.local':'owner'}, docs:setup(true)}, x = await open(db), {p} = x;
  const day = await p.evaluate(() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); }), mon = day.slice(0, 7);
  db.rpc = {shopify_status:() => ({connected:true, last_ok:new Date().toISOString(), state:'ok'}), books_sales_year:a => a.p_year === +day.slice(0, 4) ? [{month:mon, net:1000, cost:0, net_with_cost:0, lines_no_cost:0, first_day:mon + '-01'}] : []};
  const cors = {'access-control-allow-origin':'*', 'access-control-allow-headers':'*'};
  await x.ctx.route(/\/rest\/v1\/shopify_order_lines/, r => r.request().method() === 'OPTIONS' ? r.fulfill({status:204, headers:cors, body:''}) : r.fulfill({status:200, contentType:'application/json', headers:cors, body:JSON.stringify([{day, order_id:1, variant_id:null, qty:1, net:600}, {day, order_id:2, variant_id:null, qty:1, net:400}])}));
  await x.ctx.route(/\/rest\/v1\/books_inventory/, r => r.request().method() === 'OPTIONS' ? r.fulfill({status:204, headers:cors, body:''}) : r.fulfill({status:200, contentType:'application/json', headers:cors, body:JSON.stringify([{id:1, as_of:mon + '-01', kind:'auto', units:9, value_cost:5000, no_cost:0}])}));
  const go = async (site, hash) => { await p.evaluate(([s, h]) => { const S = SSApp.state(); S.site = s; S.booksSite = s; S.tier = 'owner'; SSApp.save(true); location.hash = '#/x'; location.hash = h; }, [site, hash]); await p.waitForTimeout(2500); return (await p.locator('main').innerText()).replace(/\s+/g, ' '); };
  const year = site => p.evaluate(async ([s, y]) => { const c = await SSApp.books.compute(y, s); return [c.salesTotal, !!(c.end && c.end.v), c.cogs]; }, [site, +day.slice(0, 4)]);
  const SAY = /Shopify's sales all count at Fig Books/;

  await x.start('olive@t.local'); await x.wait('saved');
  let t = await go('main', '#/money'); ok(/Sales in: \$1,000\.00/.test(t) && !SAY.test(t), 'A. Money at the first place has Shopify\'s sales');
  t = await go('stays', '#/money'); ok(/Sales in: \$0\.00/.test(t) && !/only[^.]*\$1,000/.test(t) && SAY.test(t), 'A. Money at the second does not count them again, and says where they count');
  t = await go('stays', '#/books'); ok(SAY.test(t), 'A. so does Tax year');
  t = await go('stays', '#/week'); ok(!/\$1,000/.test(t) && SAY.test(t), 'A. and the Weekly summary');
  t = await go('stays', '#/sales'); ok(SAY.test(t), 'A. and Today\'s sales');
  const [a, m, s] = [await year('all'), await year('main'), await year('stays')];
  ok(a[0] === 1000 && m[0] === 1000 && s[0] === 0 && a[1] && m[1] && !s[1], 'A. Tax year: all 1000, first 1000, second 0; Shopify\'s stock value counts once too: ' + JSON.stringify([a, m, s]));

  // typed stock counts have no place on them either
  await p.evaluate(y => { const c = SSApp.books.compute; SSApp.books.typed = s => c(y, s, {begInv:8000, endInv:500}).then(c => [c.beg.v, c.end.v, c.cogs]); }, +day.slice(0, 4));
  const T = s => p.evaluate(s => SSApp.books.typed(s), s), [ta, tm, ts] = [await T('all'), await T('main'), await T('stays')];
  ok(ta[2] === 7500 && tm[2] === 7500 && ts[2] === 0, 'A. a typed stock count is a cost once, at the first place: ' + JSON.stringify([ta, tm, ts]));

  // C
  const file = async (name, text) => { await p.setInputFiles('main input[type=file]', {name, mimeType:'text/csv', buffer:Buffer.from(text)}); await p.waitForTimeout(400); };
  const tap = async w => { await p.locator('main button', {hasText:w}).first().click(); await p.waitForTimeout(500); };
  await p.evaluate(() => { const S = SSApp.state(); S.pay = S.pay || {}; S.pay.oldHours = {stays:{'kit moss':{n:'Kit Moss', d:{'2026-01-05':7.5}}}}; S.shifts.team = {main:[], stays:[{id:'k1', n:'Kit Moss', tier:'staff'}]}; SSApp.save(true); });
  await go('main', '#/bringin'); await file('timesheets.csv', 'Name,Date,Clock In,Clock Out,Actual Hours\nDana Fields,01/06/2026,9:00 AM,5:00 PM,8.00\n'); await tap('Save the hours');
  const hrs = () => p.evaluate(() => { const o = SSApp.state().pay.oldHours; return [Object.keys(o.main || {}).length, Object.keys(o.stays || {}).length, SSApp.state().shifts.team.stays.length]; });
  ok(JSON.stringify(await hrs()) === '[1,1,1]', 'C. old hours saved at the first place');
  t = await go('stays', '#/bringin'); ok(/At Fig Books\./.test(t), 'C. from the second place, the result says where it was saved');
  await tap('Undo'); ok(JSON.stringify(await hrs()) === '[0,1,1]' && await p.evaluate(() => SSApp.state().site) === 'stays', 'C. Undo takes the first place\'s back, and leaves this one\'s alone');

  // B
  await x.blank(); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); db.docs = setup(false);
  await x.start('olive@t.local'); await x.wait('saved');
  t = await go('main', '#/money'); ok(/Sales in: \$1,000\.00/.test(t) && !/all count at/.test(t), 'B. one place: Money as before');
  const o = await year('main'); ok(o[0] === 1000 && o[1], 'B. and Tax year');
  ok(!x.errs.length, 'no page errors' + (x.errs.length ? ': ' + x.errs.join(' | ') : ''));
  await x.b.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
