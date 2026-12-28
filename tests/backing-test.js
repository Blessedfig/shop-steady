// Run: node tests/backing-test.js [screenshot folder]
// Every tutorial backed by evidence (Christian, Dec 5 2026): each lesson, course and guide has a computed evidence status;
// research tutorials with nothing behind them must name the research topic that will cover them; every record a
// tutorial points at exists; every source a lesson cites is a graded record; the box shows agree / disputed / strength.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, ''));
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));
  const view = async (tier, hash) => { await page.evaluate(o => { const A = window.SSApp; A.state().tier = o.tier; A.save(true); A.fillSwitchers && A.fillSwitchers(); if (location.hash === o.hash) A.route(); else location.hash = o.hash; }, { tier, hash }); await page.waitForTimeout(300); };
  const txt = () => page.locator('main').innerText();

  const data = await page.evaluate(() => { const A = window.SSApp, E = window.SSEvidence, B = window.SSBasicsData;
    const all = A.allTutorials().map(t => { const l = t.key.indexOf('lesson:') === 0 ? B.lessons[t.key.slice(7)] : null; const x = E.backing(t.key, l ? {ev:l.ev, ch:l.ch} : {});
      return {key:t.key, level:x.level, kind:x.kind, gap:x.gap, unchecked:x.unchecked.length}; });
    const badIds = Object.entries(E.links).flatMap(([k, L]) => [...(L.ids||[]), ...(L.vs||[])].filter(id => !E.findings[id]).map(id => k+':'+id));
    const badGap = Object.entries(E.links).filter(([, L]) => L.gap && !E.topics[L.gap]).map(([k]) => k);
    const orphan = Object.keys(E.links).filter(k => k.indexOf('lesson:') === 0 && !B.lessons[k.slice(7)]);
    return {all, badIds, badGap, orphan}; });
  const by = lv => data.all.filter(t => t.level === lv).length;
  console.log('tutorials', data.all.length, 'strong', by('strong'), 'some', by('some'), 'weak', by('weak'), 'none', by('none'), 'official', by('official'), 'fact', by('fact'), 'howto', by('howto'), 'rule', by('rule'));
  ok(data.all.length >= 44 + 8 + 20, 'every lesson, course and guide is listed (' + data.all.length + ')');
  ok(!data.badIds.length, 'every record a tutorial points at exists ' + data.badIds.join(' '));
  ok(!data.badGap.length && !data.orphan.length, 'every link names a real topic and a real lesson ' + data.badGap.concat(data.orphan).join(' '));
  const unplanned = data.all.filter(t => ['none', 'weak'].includes(t.level) && !t.gap).map(t => t.key);
  ok(!unplanned.length, 'every unbacked or weak tutorial names the research round that will cover it ' + unplanned.join(' '));
  const ungraded = data.all.filter(t => t.unchecked).map(t => t.key);
  ok(!ungraded.length, 'every source a lesson cites is a graded record ' + ungraded.join(' '));

  await view('owner', '#/lesson/regulars'); let t = await txt();
  ok(/What the research says/.test(t) && /Most checked studies agree/.test(t) && /Where it is disputed/.test(t), 'a lesson shows agree / disputed / strength');
  ok(/Strong evidence|Some evidence/.test(t) && /no published data/.test(t), 'regulars: strength chip and the Bain figure flagged');
  await page.locator('.lk-research').scrollIntoViewIfNeeded(); await page.locator('.lk-research').screenshot({ path: path.join(OUT, 'research-box-regulars.png') });
  await view('owner', '#/lesson/teamvoice'); t = await txt();
  ok(/Strong evidence/.test(t) && /feeling safe to speak up|stayed quiet|welcomes ideas/i.test(t), 'team voice lesson shows its round 15 research');
  await view('owner', '#/lesson/skills'); t = await txt();
  ok(/Strong evidence/.test(t) && /practice questions beat re-reading/.test(t), 'training lesson shows its round 13 research');
  await view('owner', '#/hire'); t = await page.evaluate(() => { const d = document.querySelector('#hire-find'); return d ? d.textContent : 'NOSTEP ' + document.querySelector('main').innerText.slice(0, 300); }); if (!/research/.test(t)) console.log(t.slice(0, 400));
  ok(/What the research says/.test(t) && /referral/.test(t), 'hiring steps show their research');
  await view('staff', '#/course/frontdesk'); t = await txt();
  ok(/What the research says/.test(t), 'a training course shows the box');
  await view('owner', '#/guide/' + data.all.find(x => x.key.indexOf('guide:') === 0).key.slice(6)); t = await txt();
  ok(/How-to steps/.test(t), 'a how-to guide is marked as how-to steps, not research');
  await view('owner', '#/backing'); t = await txt();
  ok(/The evidence behind every tutorial/.test(t) && /Backed by studies/.test(t) && /Rules, facts and how-to steps/.test(t), 'owner coverage list');
  await page.waitForTimeout(400); t = await txt();
  ok(/What it could be worth a year/.test(t) && /\$[\d,]+ to \$[\d,]+ more sales/.test(t) && /study-backed moves together/.test(t), 'owner sees yearly dollar ranges on their own sales');
  await page.locator('.ev-worth').screenshot({ path: path.join(OUT, 'worth.png') });
  await page.screenshot({ path: path.join(OUT, 'backing-list.png'), fullPage: true });
  await view('owner', '#/designwhy'); t = await txt();
  const all = await page.evaluate(() => document.body.textContent);
  ok(/Why the app is built this way/.test(t) && /New and Expert modes/.test(t) && /Kalyuga/.test(all) && /off-topic/i.test(all), 'design research page lists choices with studies and disputes');
  ok(await page.locator('[data-design]').count() >= 13, 'every design choice is listed');
  await page.screenshot({ path: path.join(OUT, 'design-why.png'), fullPage: true });
  await view('staff', '#/backing'); t = await txt();
  ok(!/Backed by studies/.test(t), 'staff do not see the coverage list');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
