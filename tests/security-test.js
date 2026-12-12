// Run: node tests/security-test.js [screenshot folder]. Demo-mode check of Cameras and security (security.js):
// all parts show for the owner, the theft-cost math is right, camera-plan ticks save, Expert mode folds the parts,
// staff see only their part, the four lessons render with their research box, and every new record is graded.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || require('os').tmpdir();
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
(async () => {
  const b = await chromium.launch();
  const errs = [], ok = m => console.log('PASS ' + m), bad = m => { console.log('FAIL ' + m); errs.push(m); };
  for (const [label, vp] of [['phone', {width:390, height:844}], ['desktop', {width:1280, height:900}]]){
    const ctx = await b.newContext({viewport:vp, deviceScaleFactor:label === 'phone' ? 2 : 1, serviceWorkers:'block'});
    await ctx.route('https://shop.test/**', r => { let u = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (u.endsWith('/')) u += 'index.html';
      const f = path.join(ROOT, u); if (!fs.existsSync(f)) return r.fulfill({status:404, body:''}); r.fulfill({status:200, body:fs.readFileSync(f), headers:{'content-type':types[path.extname(f)] || 'application/octet-stream'}}); });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => bad(label + ' pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) bad(label + ' ' + m.text()); });
    await p.goto('https://shop.test/shop-steady/app/?demo#/home');
    await p.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
    const view = async (tier, hash) => { await p.evaluate(o => { const A = SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, {tier, hash}); await p.waitForTimeout(450); };
    const main = () => p.locator('main').innerText();
    const shot = async n => { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await p.screenshot({path:path.join(OUT, 'security-' + n + '-' + label + '.png'), fullPage:true}); };

    // data: records graded, lessons backed
    const d = await p.evaluate(() => { const E = SSEvidence, B = SSBasicsData, D = SSSecurityData;
      const missing = D.rows.filter(r => !E.findings[r[0]]).map(r => r[0]);
      const levels = D.lessons.map(id => { const l = B.lessons[id]; const x = E.backing('lesson:' + id, {ev:l.ev, ch:l.ch}); return [id, x.level, x.unchecked.length]; });
      return {missing, levels, chapter:B.chapters.some(c => c[0] === 'security'), learn:Object.keys(SSLearnData).filter(k => /lesson:(watch|cameras|footage|shrinkcost)/.test(k)).length}; });
    if (d.missing.length) bad(label + ' records not in SSEvidence: ' + d.missing.join(' ')); else ok(label + ': all ' + 'security records are graded in the evidence base');
    const weak = d.levels.filter(([, lv, un]) => ['weak','none'].includes(lv) || un);
    if (weak.length) bad(label + ' lessons weak or citing ungraded sources: ' + JSON.stringify(weak)); else ok(label + ': lessons backed ' + d.levels.map(x => x[0] + '=' + x[1]).join(', '));
    if (!d.chapter || d.learn !== 4) bad(label + ' chapter or simple-steps extras missing'); else ok(label + ': chapter + simple steps for all 4 lessons');

    // owner, New mode
    await p.evaluate(() => SSApp.setHelpLevel && SSApp.setHelpLevel('new'));
    await view('owner', '#/security'); await p.waitForTimeout(400);
    const folded = await p.evaluate(() => [...document.querySelectorAll('.sec-part')].filter(x => !x.open).map(x => x.id));
    if (!folded.includes('sec-cameras') || folded.includes('sec-who') || folded.includes('sec-cost')) bad(label + ' New mode folding wrong ' + folded.join(' ')); else ok(label + ': New mode opens the tools and "who steals", folds the rest with its why showing');
    await shot('0-owner-first-look');
    await p.evaluate(() => document.querySelectorAll('.sec-part').forEach(x => x.open = true));
    let t = await main();
    for (const w of ['Cameras and security','What theft costs you','Your camera plan','Who steals','What raises theft','Wisconsin law','For your kind of business','Is theft going up or down','New here? Three steps','Never point a camera at'])
      if (!t.includes(w)) bad(label + ' missing "' + w + '"');
    ok(label + ': owner sees every part');
    if (!/Shops \(books/.test(t)) bad(label + ' bookstore not matched to the retail fit'); else ok(label + ': bookstore gets the shops fit');
    // math: 100,000 sales, 2% shrink, 50% gm, 5% net -> $2,000 retail, $1,000 cost, $20,000 to earn back
    await p.evaluate(() => { const m = SSSecurity.mine(); Object.assign(m, {sales:100000, rate:2, gm:50, net:5}); SSApp.save(true); });
    await view('owner', '#/home'); await view('owner', '#/security'); t = await main();
    if (!t.includes('$2,000') || !t.includes('$1,000') || !t.includes('$20,000')) bad(label + ' cost math wrong: ' + (t.match(/\$[\d,]+/g) || []).slice(0, 6).join(' ')); else ok(label + ': $2,000 missing -> $1,000 at cost -> $20,000 of sales to earn back');
    if (!/could be worth \$[\d,]+ to \$[\d,]+/.test(t)) bad(label + ' no dollar range from SSEvidence.worth'); else ok(label + ': dollar range from SSEvidence.impact shown');
    // typing updates it live
    const rate = p.locator('input[aria-label="Shrink, % of sales"]'); await rate.fill('1'); await p.waitForTimeout(150);
    if (!(await main()).includes('$10,000')) bad(label + ' typing did not update'); else ok(label + ': typing the shrink % updates the math');
    // plan tick saves
    await p.locator('input[aria-label="The front door, facing in, at head height"]').check(); await p.waitForTimeout(300);
    const placed = await p.evaluate(() => !!SSSecurity.mine().placed.door);
    if (!placed) bad(label + ' plan tick not saved'); else ok(label + ': camera plan tick saved');
    if (!/1 of 7 covered/.test(await main())) bad(label + ' plan count not shown'); else ok(label + ': plan shows 1 of 7 covered');
    await p.evaluate(() => window.scrollTo(0, 0)); await shot('1-owner-new');

    // Expert: parts fold, calculator + plan stay open
    await p.evaluate(() => SSApp.setHelpLevel('expert')); await view('owner', '#/home'); await view('owner', '#/security');
    const open = await p.evaluate(() => [...document.querySelectorAll('.sec-part')].map(x => x.id + ':' + x.open));
    if (!open.includes('sec-cost:true') || !open.includes('sec-plan:true') || !open.includes('sec-who:false')) bad(label + ' expert folding wrong ' + open.join(' ')); else ok(label + ': Expert folds the reading, keeps the tools open');
    if ((await main()).includes('New here? Three steps')) bad(label + ' expert still sees the starter'); else ok(label + ': Expert hides the starter steps');
    await shot('2-owner-expert');
    await p.evaluate(() => SSApp.setHelpLevel('new'));

    // staff: their part only
    await view('staff', '#/security'); t = await main();
    if (await p.locator('#sec-cost').count() || !t.includes('never confront')) bad(label + ' staff view wrong: ' + t.slice(0, 300)); else ok(label + ': staff see only their part');

    // lessons render with research
    for (const id of ['watch','cameras','footage','shrinkcost']){
      await view('owner', '#/lesson/' + id); t = await main();
      if (!/What the research says|Strong evidence|Some evidence|Law and tax facts/.test(t)) bad(label + ' lesson ' + id + ' has no research box'); else ok(label + ': lesson ' + id + ' renders with its evidence');
      if (id === 'watch' && label === 'phone') await shot('3-lesson-watch');
    }
    await view('owner', '#/lesson/cameras'); if (label === 'phone') await shot('4-lesson-cameras');
    // the area tile
    await view('owner', '#/stock'); t = await main();
    if (!t.includes('Cameras and security')) bad(label + ' no tile in Stock'); else ok(label + ': tile in Stock > Theft and cameras');
    await ctx.close();
  }
  await b.close();
  console.log(errs.length ? errs.length + ' FAILED' : 'ALL PASS');
  process.exit(errs.length ? 1 : 0);
})();
