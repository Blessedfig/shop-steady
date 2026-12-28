// Run: node tests/print-pay-guard-test.js. Security review, Dec 24 2026:
//   1. A count or price in the shared copy that isn't a number can't put code on a printed batch list or receipt.
//   2. A pay link orders the book only when the money covers the price or the deposit; otherwise a person looks.
const {open, ok, end, APP} = require('./helpers-signedin');
const path = require('path');
(async () => {
  const BAD = '<img src=x onerror=alert(1)>';
  const oneoff = require(path.join(__dirname, '../app/oneoff.js')), reg = require(path.join(__dirname, '../app/register.js'));
  const sheet = oneoff.batchSheet([{title:BAD, cat:BAD, qty:BAD, price:BAD, cost:BAD, code:BAD, details:BAD, status:'new'}, {title:'Vase', cat:'Glass', qty:2, price:10, cost:4, code:'A1', status:'new'}], BAD, null, new Date(2026, 11, 24)).html;
  ok(!sheet.includes('<img src=x'), 'batch list: nothing typed in a record becomes part of the page');
  ok(sheet.includes('<td class="r">2</td><td class="r">$10.00</td>') && sheet.includes('$20.00 at full price'), 'batch list: real counts and prices print as before');
  const sale = {no:BAD, at:'2026-12-24T12:00:00Z', rate:BAD, sub:BAD, disc:BAD, tax:BAD, total:BAD, voided:BAD, pay:{method:BAD, tendered:BAD, change:BAD}, lines:[{t:BAD, qty:BAD, price:BAD}]};
  ok(!reg.receiptHtml(sale, BAD).includes('<img'), 'receipt: nothing typed in a record becomes part of the page');
  const good = reg.receiptHtml({no:'R1', at:'2026-12-24T12:00:00Z', rate:8, sub:20, disc:0, tax:1.6, total:21.6, pay:{method:'Cash', tendered:25, change:3.4}, lines:[{t:'Mug', qty:2, price:10}]}, 'Shop');
  ok(good.includes('2 × Mug') && good.includes('$20.00') && good.includes('$21.60') && good.includes('$3.40'), 'receipt: a real sale prints as before');

  const team = {main:[{id:'pO', n:'Olive', tier:'owner'}]};
  const t = await open({roles:{'olive@t.local':'owner'}, docs:{shifts:{version:1, data:{v:1, team, sched:{main:[]}, punches:{main:[]}, checks:{}, lists:{}, opts:{main:{}}}}}}, {});
  ok(await t.start('olive@t.local'), 'the owner is signed in');
  const rule = await t.p.evaluate(() => { const c = SSApp.payCovers, d = SSApp.depositFor(40).amount;
    return {d, full:c({price:40}, 40), over:c({price:40}, 43.3), text:c({price:'40'}, '40.00'), dep:d ? c({price:40}, d) : 'deposit', cent:c({price:40}, 0.01), none:c({price:40}), nul:c({price:40}, null), odd:c({price:40}, 'lots'), noprice:c({}, 40)}; });
  ok(rule.full === 'full' && rule.over === 'full' && rule.text === 'full', 'the whole price (or more, with tax) counts as paid');
  ok(rule.dep === 'deposit', 'the deposit counts as a deposit (deposit on $40: $' + rule.d + ')');
  ok(rule.cent === 'short', 'one cent is not paid');
  ok(rule.none === 'check' && rule.nul === 'check' && rule.odd === 'check' && rule.noprice === 'check', 'no amount, or no price to compare with: "check"');

  // Four paid links: in full, a deposit, one cent, and an older server that doesn't say how much.
  const at = '2026-12-24T18:00:00Z'; let asked = 0;
  t.db.fn = {'shopify-sync':b => b.action === 'paylink-check' ? (asked++, {paid:{Lfull:{order:'#1', at, paid:43.3}, Ldep:{order:'#2', at, paid:rule.d}, Lcent:{order:'#3', at, paid:0.01}, Lold:{order:'#4', at}}}) : {}};
  const got = await t.p.evaluate(async () => {
    const A = SSApp, S = A.state(); SSWantBook.checkPaid(false); // makes the list
    S.wants = S.wants && Array.isArray(S.wants.list) ? S.wants : {list:[]}; const W = S.wants.list;
    ['full', 'dep', 'cent', 'old'].forEach(id => W.push({id, site:S.site, title:'Book ' + id, text:'Book ' + id, name:'Pat', status:'request', price:40, at:new Date().toISOString(), by:'Olive', pick:{v:'x', t:'Vendor'}, pay:{id:'L' + id, url:'https://pay.example/' + id}}));
    A.save(true); await SSWantBook.checkPaid(true); location.hash = '#/wantbook'; await new Promise(r => setTimeout(r, 900));
    return {rows:Object.fromEntries(W.map(x => [x.id, {status:x.status, paidAt:x.paidAt || '', paid:x.paid == null ? null : x.paid, why:(x.payCheck || {}).why || ''}])), flags:document.querySelectorAll('.paycheck').length}; });
  ok(asked > 0, 'the server is asked which links are paid');
  ok(got.rows.full.status !== 'request' && got.rows.full.paidAt && got.rows.full.paid === 40, 'paid in full: ordered by itself, as before ' + JSON.stringify(got.rows.full));
  ok(got.rows.dep.status !== 'request' && got.rows.dep.paid === rule.d, 'the deposit is paid: ordered, and marked with what was really paid ' + JSON.stringify(got.rows.dep));
  ok(got.rows.cent.status === 'request' && !got.rows.cent.paidAt && got.rows.cent.why === 'short', 'one cent paid: not ordered');
  ok(got.rows.old.status === 'request' && !got.rows.old.paidAt && got.rows.old.why === 'check', 'the amount is missing: not ordered by itself');
  ok(got.flags === 2, 'both say "Check the amount" on the request (' + got.flags + ')');
  ok(!t.errs.length, 'no page errors ' + t.errs.slice(0, 2).join(' | '));
  await t.b.close(); end();
})();
