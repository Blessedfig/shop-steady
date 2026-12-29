// Run: node tests/step-pics-test.js [screenshot folder]
// Example pictures under lesson steps (basics.js stepPics, tools/draw-step-pics.mjs): every picture a step names is in the
// build, its numbered dots match its key, the ringed digit is the lowest on its number line, and on a phone the
// pictures load, fit, and leave the tick boxes working.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: OUT ? 2 : 1, serviceWorkers: 'block', hasTouch: true });
  await ctx.route('https://shop.test/**', r => {
    let f = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/shop-steady/, '')); if (f.endsWith('/')) f += 'index.html';
    f = path.join(ROOT, f); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
  });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://shop.test/shop-steady/app/?demo#/home');
  await page.waitForFunction(() => window.SSApp && document.querySelector('main .view'));

  const pics = await page.evaluate(() => Object.values(window.SSBasicsData.lessons).flatMap(l => (l.steps || []).flatMap((s, i) => (s.pics || []).map(p => ({ at: l.id + ' step ' + (i + 1), ...p })))));
  ok(pics.length >= 8, pics.length + ' step pictures in the lessons');
  for (const p of pics) {
    const f = path.join(ROOT, 'app/art/steps', p.src + '.svg'), s = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    const dots = [...s.matchAll(/font-weight="800" fill="#fff" text-anchor="middle">(\d+)<\/text>/g)].map(m => +m[1]).sort((x, y) => x - y).join();
    ok(s && p.alt && p.cap && dots === p.key.map((_, i) => i + 1).join(), p.at + ': ' + p.src + ' is drawn, described, and its dots match its key');
  }
  // the one mistake that would teach the wrong lesson: a ring around a digit that isn't the lowest
  const s = fs.readFileSync(path.join(ROOT, 'app/art/steps/rare-numberline.svg'), 'utf8'), rows = {};
  for (const m of s.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-size="27"[^>]*>(\d+)<\/text>/g)) (rows[m[2]] = rows[m[2]] || []).push([+m[1], +m[3]]);
  const rings = [...s.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)"/g)].map(m => [+m[1], +m[2]]);
  const ringed = Object.entries(rows).map(([y, ds]) => { const r = rings.find(q => Math.abs(q[1] - (+y - 9)) < 1), d = r && ds.find(x => x[0] === r[0]); return d && d[1] === Math.min(...ds.map(x => x[1])) ? d[1] : 'wrong'; });
  ok(ringed.join() === '1,1,7,2', 'the ring sits on the lowest number of each line: ' + ringed.join());

  await page.evaluate(() => { const A = window.SSApp; A.state().tier = 'owner'; A.save(true); location.hash = '#/lesson/rarebooks'; });
  await page.waitForSelector('.step-pic img');
  const seen = await page.evaluate(async () => { const I = [...document.querySelectorAll('.step-pic img')]; I.forEach(i => { i.loading = 'eager'; }); await Promise.all(I.map(i => i.decode()));
    return { n: I.length, steps: document.querySelectorAll('.gsteps>li').length, bare: [...document.querySelectorAll('.gsteps>li')].filter(l => !l.querySelector('.step-pic img')).length, wide: document.documentElement.scrollWidth - innerWidth }; });
  ok(seen.n === 8 && seen.steps === 7 && seen.bare === 0, 'all 7 steps of the rare book lesson show a picture');
  ok(seen.wide <= 0, 'nothing runs off the side of a phone');
  if (OUT) await page.addStyleTag({ content: 'nav,.bottom,.tabbar{display:none!important}' });
  if (OUT) for (let i = 0; i < 7; i++) await page.locator('.gsteps>li').nth(i).screenshot({ path: path.join(OUT, 'step' + (i + 1) + '.png') });
  await page.locator('.gtick').first().check();
  ok(/1 of 7 done/.test(await page.locator('.gprog').innerText()), 'ticking a step still counts');
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join('; ') : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
