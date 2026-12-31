// Round 54 (Dec 20): Business plan, Your building and Get loan-ready follow the owner's login to a new device, and a
// store manager's device never gets them. Run: bash tests/data-safety/db.sh "$PWD" && node tests/data-safety/plans-test.js
const { chromium } = require('playwright');
const B = require('./bridge.js');
const ROOT = process.env.ROOT || require('path').resolve(__dirname, '../..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const server = async k => ((await B.q('select data from app_docs where key=$1', [k])).rows[0] || {}).data;
(async () => {
  const br = await chromium.launch();
  const dev = async email => { const ctx = await B.newDevice(br, ROOT, {}); const p = await ctx.newPage(); p.on('dialog', d => d.accept());
    p.on('pageerror', e => console.log('PAGEERR', email, e.message)); await B.signIn(p, email); return {ctx, p}; };
  const O = await dev('owner@test.local');
  ok(await O.p.evaluate(() => SSApp.plansShared === true), 'the database says plan areas may be shared (owner only)');
  await O.p.evaluate(() => { const S = SSApp.state(), s = S.site;
    S.bizplan = {[s]:{aud:'loan', ans:{ask:'Fix the roof over the back room'}}}; S.building = {[s]:{sys:{roof:{cond:'poor', cost:8400}}, notes:'Roof leaks every spring', ticks:{}}};
    S.loanready = {[s]:{amount:15000}}; SSApp.save(); });
  await O.p.waitForTimeout(4000);
  ok(JSON.stringify(await server('bizplan') || '').includes('Fix the roof'), 'Business plan answer reached the account');
  ok(JSON.stringify(await server('building') || '').includes('Roof leaks'), 'Your building reached the account');
  ok(JSON.stringify(await server('loanready') || '').includes('15000'), 'Get loan-ready reached the account');
  const O2 = await dev('owner@test.local'); await O2.p.waitForTimeout(2500);
  ok(await O2.p.evaluate(() => JSON.stringify(SSApp.state().bizplan || {}).includes('Fix the roof') && JSON.stringify(SSApp.state().building || {}).includes('Roof leaks')), 'a second owner device has the plan and the building');
  await O2.p.evaluate(() => { location.hash = '#/building'; }); await O2.p.waitForTimeout(800);
  ok(/Saved to your login, owner only/.test(await O2.p.locator('main').innerText()), 'Your building says it is saved to the login, owner only');
  const M = await dev('mgr@test.local'); await M.p.waitForTimeout(2500);
  const mgr = await M.p.evaluate(() => JSON.stringify([SSApp.state().bizplan, SSApp.state().building, SSApp.state().loanready]));
  ok(!/Fix the roof|Roof leaks|15000/.test(mgr), 'a store manager\'s device gets none of it');
  const rd = await M.p.evaluate(async () => { const r = await SSApp.sb.rpc('read_docs', {keys:['bizplan','building','loanready']}); return JSON.stringify(r.data || r.error || null); }).catch(e => 'err ' + e.message);
  ok(!/Fix the roof|Roof leaks|15000/.test(rd), 'and the database won\'t hand it to a manager');
  // sec w14: the lender package's "Did you file 2025? Paid with the return" answer is in 'duties' (owner only), not 'tax'
  await O.p.evaluate(() => { const S = SSApp.state(), s = S.site; S.duties = S.duties || {}; S.duties[s] = Object.assign({}, S.duties[s], {filed:{2025:{yes:true, paid:4321}}}); SSApp.save(); });
  await O.p.waitForTimeout(4000);
  ok(JSON.stringify(await server('duties') || '').includes('4321') && !JSON.stringify(await server('tax') || '').includes('4321'), 'the "filed 2025" answer reached the account under duties, not tax');
  const F = await dev('staff@test.local'); await F.p.waitForTimeout(2500);
  ok(!JSON.stringify(await F.p.evaluate(() => [SSApp.state().duties, SSApp.state().tax])).includes('4321'), 'a Front desk device does not get the "filed 2025" answer');
  const rf = await F.p.evaluate(async () => { const r = await SSApp.sb.rpc('read_docs', {keys:['duties']}); return JSON.stringify(r.data || r.error || null); }).catch(e => 'err ' + e.message);
  ok(!/4321/.test(rf), 'and the database won\'t hand it to Front desk');
  await br.close(); await B.pool.end().catch(() => {});
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
