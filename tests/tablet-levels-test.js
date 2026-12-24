// The store tablet, signed in as the owner, must show a tapped-in person exactly what a tablet signed in at that
// person's own level would show, on every screen in the app. Opens every screen twice (owner's login, then their own
// level) for a Front desk person and for a manager, and compares the words. Also: nobody tapped in opens no manager
// screen, and no screen gives a way up to a higher level.
// Run: node tests/tablet-levels-test.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  // One browser per way of signing in, each going through every screen in the same order from the same start.
  async function walk(login, tier) {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await ctx.route('https://shop.test/**', r => {
      const u = new URL(r.request().url()); let f = decodeURIComponent(u.pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
      f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await ctx.route(/^https:\/\/(?!shop\.test)/, r => r.abort());
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.dismiss());
    await page.clock.setFixedTime(new Date('2026-12-22T11:00:00-06:00'));
    await page.goto('https://shop.test/shop-steady/app/?demo#/home');
    await page.locator('main .view').first().waitFor();
    await page.waitForFunction(() => SSApp.allLoaded() && window.SSShifts && SSApp.state().shifts && SSApp.state().shifts.v === 1, null, { timeout: 30000 });
    const out = await page.evaluate(async ([login, tier]) => {
      const A = SSApp, S = A.state(), wait = ms => new Promise(r => setTimeout(r, ms));
      if (A.setHelpLevel) A.setHelpLevel('expert');
      localStorage.setItem('shop-steady-kiosk', S.site); document.body.classList.add('kiosk');
      const p = tier && S.shifts.team[S.site].find(x => x.tier === tier);
      Object.values(S.mods[S.site] || {}).forEach(m => { if (m && typeof m === 'object') m.on = true; }); // every part of the app switched on
      A.myRole = login; S.tier = login; S.kioskWho = null; A.save(true); A.route();
      const start = JSON.stringify(S), res = {}, up = [];
      for (const id of Object.keys(A.VIEWS).sort()) {
        const base = JSON.parse(start); Object.keys(S).forEach(k => delete S[k]); Object.assign(S, base);
        S.kioskWho = p ? { n: p.n, id: p.id, at: Date.now() - 600, since: Date.now() - 200000 } : null;
        A.save(true); location.hash = '#/' + id; A.route(); await wait(130);
        const m = document.querySelector('main').cloneNode(true);
        m.querySelectorAll('script,style').forEach(x => x.remove());
        res[id] = m.textContent.replace(/\s+/g, ' ').trim();
        const lvl = A.RANK[tier || 'staff'];
        if (p) document.querySelectorAll('#tierSel option, main select[name=tier] option').forEach(o => { if (!o.hidden && !o.disabled && A.RANK[o.value] > lvl) up.push(id + ':' + o.value); });
      }
      return { res, up, min: Object.fromEntries(Object.entries(A.VIEWS).map(([k, v]) => [k, v.min || ''])), RANK: A.RANK };
    }, [login, tier]);
    await ctx.close();
    return Object.assign(out, { errs });
  }

  for (const tier of ['staff', 'manager']) {
    const [mine, own] = [await walk('owner', tier), await walk(tier, tier)];
    delete own.res.upkeep; // on purpose: there the store tablet adds where to tap in for a safety check
    const ids = Object.keys(own.res), diff = ids.filter(id => mine.res[id] !== own.res[id]);
    ok(ids.length > 100 && !diff.length, tier + ' tapped in on the owner\'s tablet: all ' + ids.length + ' screens read the same as at their own level' + (diff.length ? '; different: ' + diff.join(', ') : ''));
    for (const id of diff.slice(0, 40)) { const x = mine.res[id], y = own.res[id]; let i = 0; while (i < x.length && x[i] === y[i]) i++; console.log('   ' + id + '\n      owner\'s tablet: …' + x.slice(Math.max(0, i - 40), i + 160) + '\n      own level:      …' + y.slice(Math.max(0, i - 40), i + 160)); }
    ok(!mine.up.length, tier + ': no menu offers a higher level' + (mine.up.length ? ': ' + [...new Set(mine.up)].slice(0, 8).join(', ') : ''));
    ok(!mine.errs.length && !own.errs.length, tier + ': no page errors ' + mine.errs.concat(own.errs).slice(0, 3).join(' | '));
  }
  const none = await walk('owner', null);
  // Security review, Dec 24 2026: the owner's own buttons and views stood open on the counter until someone tapped in.
  const desk = await walk('staff', null), lock = /opens this one/;
  const more = Object.keys(desk.res).filter(id => id !== 'upkeep' && !lock.test(none.res[id]) && none.res[id] !== desk.res[id]); // upkeep: on purpose, as above
  ok(!more.length, 'nobody tapped in: the owner\'s tablet shows only what a Front desk tablet shows' + (more.length ? '; different: ' + more.join(', ') : ''));
  for (const id of more.slice(0, 20)) console.log('   ' + id + '\n      ' + none.res[id].slice(0, 300) + '\n      ' + desk.res[id].slice(0, 300));
  const open = Object.keys(none.res).filter(id => none.RANK[none.min[id]] >= 2 && !/opens? this one|PIN|Can't open/i.test(none.res[id]));
  ok(!open.length, 'nobody tapped in: no lead, manager or owner screen is open' + (open.length ? ': ' + open.join(', ') : ''));
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})();
