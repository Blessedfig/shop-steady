// A photo taken with no connection (damage claim, receipt) reaches the shared copy later and shows on another device.
const { chromium } = require('playwright');
const B = require('./bridge.js');
const ROOT = process.env.ROOT || require('path').resolve(__dirname, '../..');
const ok = m => console.log('PASS ' + m), bad = m => console.log('FAIL ' + m);
const IMG = 'data:image/jpeg;base64,' + Buffer.alloc(3000, 7).toString('base64');
(async () => {
  const br = await chromium.launch();
  const dev = async (email) => { const ctx = await B.newDevice(br, ROOT); const p = await ctx.newPage(); p.on('dialog', d => d.accept()); await B.signIn(p, email); return {ctx, p}; };
  const S = await dev('staff@test.local');
  await S.p.evaluate(() => { location.hash = '#/home'; }); await S.p.waitForTimeout(1500);
  B.state.offline = true;
  const had = await S.p.evaluate(async img => { if (!SSApp.photos) return 'no photos store'; await SSApp.photos.put('ph-damage-1', img); return 'ok'; }, IMG);
  await S.p.waitForTimeout(1000);
  const q1 = await S.p.evaluate(() => SSApp.photoQueue ? SSApp.photoQueue.waiting() : -1);
  B.state.offline = false;
  await S.p.evaluate(() => { SSApp.state().notes = SSApp.state().notes || {}; SSApp.save(); window.dispatchEvent(new Event('online')); }); await S.p.waitForTimeout(4000);
  const row = (await B.q("select taken_by, length(data) n from app_photos where id='ph-damage-1'")).rows[0];
  if (row && row.taken_by === 'staff@test.local') ok('offline photo (' + had + ', ' + q1 + ' waiting) reached the shared copy once back online'); else bad('photo not in the shared copy (' + had + ', queue ' + q1 + ')');
  const O = await dev('owner@test.local');
  const got = await O.p.evaluate(async () => { const d = await SSApp.photos.get('ph-damage-1'); return d ? d.length : 0; });
  if (got > 1000) ok('owner sees the staff photo on another device'); else bad('owner cannot see the staff photo');
  await br.close(); await B.pool.end();
})().catch(e => { console.error(e); process.exit(1); });
