// A form holds the record it was opened with. When another device saved in the meantime, the app used to swap in fresh
// copies, so Save wrote to a record nobody kept: "Saved", and nothing stored (stress test, Dec 24: drawer count, vendor
// card, social post, shipment, meeting notes). Two devices, one open form, for each of those areas.
const { chromium } = require('playwright');
const B = require('./bridge.js');
const ROOT = process.env.ROOT || require('path').resolve(__dirname, '../..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const server = async k => ((await B.q('select data from app_docs where key=$1', [k])).rows[0] || {}).data;
(async () => {
  const br = await chromium.launch();
  const dev = async w => { const ctx = await B.newDevice(br, ROOT, { viewport: w }); const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await B.signIn(p, 'owner@test.local'); return p; };
  const A = await dev({ width: 1280, height: 900 }), T = await dev({ width: 1024, height: 768 });
  const settle = async p => { await p.evaluate(() => SSApp.sync.push()); await p.waitForFunction(() => !SSApp.sync.waiting(), null, { timeout: 15000 }).catch(() => {}); };
  for (const k of ['notes', 'custmem', 'receiving', 'wants', 'till', 'people', 'social']) {
    // one record both devices know
    await A.evaluate(k => { const S = SSApp.state(), r = { id: 'form-' + k, site: 'main', t: 'open me', deep: { left: 0 }, lines: [{ id: 'l1', got: 0 }] };
      if (Array.isArray(S[k]) || k === 'receiving') (S[k] = Array.isArray(S[k]) ? S[k] : []).push(r); else { S[k] = S[k] || {}; (S[k][k === 'wants' ? 'list' : 'tst'] = S[k][k === 'wants' ? 'list' : 'tst'] || []).push(r); } SSApp.save(); }, k);
    await settle(A); await T.evaluate(() => SSApp.sync.pull());
    // A opens the form, T saves something else in the same area, A's copy refreshes, then A taps Save
    const held = await A.evaluate(k => { const S = SSApp.state(), L = Array.isArray(S[k]) ? S[k] : S[k][k === 'wants' ? 'list' : 'tst']; window.held = L.find(x => x.id === 'form-' + k); return !!window.held; }, k);
    const other = await T.evaluate(k => { const S = SSApp.state(), L = Array.isArray(S[k]) ? S[k] : (S[k] || {})[k === 'wants' ? 'list' : 'tst'], r = (L || []).find(x => x.id === 'form-' + k); if (!r) return false; r.t = 'changed on the tablet'; L.push({ id: 'other-' + k, site: 'main', t: 'x' }); SSApp.save(); return true; }, k);
    await settle(T); await A.evaluate(() => SSApp.sync.pull());
    await A.evaluate(() => { window.held.deep.left = 87.5; window.held.lines[0].got = 3; SSApp.save(); }); await settle(A);
    const d = await server(k), L = Array.isArray(d) ? d : (d || {})[k === 'wants' ? 'list' : 'tst'] || [], r = L.find(x => x.id === 'form-' + k) || {};
    if (!held || !other) { ok(false, k + ': not set up (' + held + ', ' + other + ')'); continue; }
    ok(r.deep && r.deep.left === 87.5 && r.lines[0].got === 3, k + ': what the open form saved is stored');
    ok(r.t === 'changed on the tablet' && L.some(x => x.id === 'other-' + k), k + ': the tablet\'s change is kept too');
  }
  await br.close(); console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
})();
